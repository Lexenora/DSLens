// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/

use dslens::{abi::*, execute, hasParserExpression, resolveDslData, resolveParserExpression};
use serde_json::{Value, json};
use std::{
    io::Write,
    process::{Command, Stdio},
    ptr,
};

fn compare(bytes: &[u8], code: u8) -> Value {
    let (status, body) = execute(bytes);
    assert_eq!(status, code);
    let response: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(response["ok"], code == 0);
    assert_eq!(response["error"].is_null(), code == 0);
    assert!(response["metadata"].is_object());
    if code != 0 {
        assert!(response["value"].is_null())
    }
    let mut child = Command::new(env!("CARGO_BIN_EXE_dslens-cli"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    child.stdin.take().unwrap().write_all(bytes).unwrap();
    let result = child.wait_with_output().unwrap();
    assert_eq!(result.status.code(), Some(code.into()));
    assert!(result.stderr.is_empty());
    assert_eq!(result.stdout, [&body[..], b"\n"].concat());
    let mut out = DslensBuffer::default();
    unsafe {
        assert_eq!(
            dslens_execute_v1(bytes.as_ptr(), bytes.len(), &mut out),
            i32::from(code)
        );
        assert_eq!(std::slice::from_raw_parts(out.data, out.len), body);
        assert_eq!(dslens_execute_v1(bytes.as_ptr(), bytes.len(), &mut out), -1);
        dslens_free_v1(&mut out);
        assert!(out.data.is_null() && out.len == 0);
        dslens_free_v1(&mut out);
    }
    response
}
fn send(operation: &str, args: Value, code: u8) -> Value {
    compare(
        &serde_json::to_vec(&json!({"operation":operation,"args":args})).unwrap(),
        code,
    )
}
#[test]
fn v1() {
    let v: Value =
        serde_json::from_str(include_str!("../../../tests/conformance/v1.json")).unwrap();
    for c in v["cases"].as_array().unwrap() {
        let data = &v["data"];
        let path = c["path"].as_str().unwrap();
        assert_eq!(json!(resolveDslData(data, path, None)), c["expected"]);
        assert_eq!(
            send("resolveDslData", json!([data, path]), 0)["value"],
            c["expected"]
        );
    }
    for c in v["detection"].as_array().unwrap() {
        let input = c["input"].as_str().unwrap();
        assert_eq!(hasParserExpression(input), c["expected"]);
        assert_eq!(
            send("hasParserExpression", json!([input]), 0)["value"],
            c["expected"].to_string()
        );
    }
}
#[test]
fn sources() {
    let plain = "Ação \u{1f4a1}\0";
    assert_eq!(
        resolveParserExpression(plain, None, None).as_deref(),
        Some(plain)
    );
    assert_eq!(
        send("resolveParserExpression", json!([plain, {}]), 0)["value"],
        plain
    );
    for (text, code) in [
        ("prefixo ${'http://example.test'}", "INVALID_EXPRESSION"),
        ("${'file:///secret'}", "INVALID_SOURCE"),
        ("${'https://example.test'}[x]", "INVALID_PATH"),
        ("${'https://example.test'}", "UNSUPPORTED_CAPABILITY"),
        (
            "${'https://example.test';{\"method\":\"HEAD\"}}.status",
            "UNSUPPORTED_CAPABILITY",
        ),
    ] {
        let r = send("resolveParserExpression", json!([text]), 1);
        assert_eq!(r["error"]["code"], code);
        assert!(!r.to_string().contains("secret"));
    }
}
#[test]
fn protocol() {
    for input in [
        b"".as_slice(),
        b"\xff",
        b"{}{}",
        br#"["hasParserExpression",["x"]]"#,
        br#"{"operation":"hasParserExpression","args":["x"],"extra":1}"#,
        br#"{"operation":"hasParserExpression","args":[],"args":["x"]}"#,
        br#"{"operation":"resolveDslData","args":[{},1]}"#,
        br#"{"operation":"resolveParserExpression","args":["x",false]}"#,
        br#"{"operation":"other","args":[]}"#,
    ] {
        assert_eq!(compare(input, 2)["error"]["stage"], "input");
    }
    let mut bytes = br#"{"operation":"hasParserExpression","args":["x"]}"#.to_vec();
    bytes.resize(dslens::MAX_INPUT, b' ');
    compare(&bytes, 0);
    bytes.push(b' ');
    compare(&bytes, 2);
}
#[test]
fn limits_and_callbacks() {
    let data = json!({"users":[{"name":"José","id":1},{"name":"José","id":2}],"a.b":"ok","secret":"${'http://example.test'}"});
    assert_eq!(
        resolveDslData(&data, ".users[@name='José'].id", None).as_deref(),
        Some("1")
    );
    assert_eq!(
        resolveDslData(&data, ".[\"a.b\"]", None).as_deref(),
        Some("ok")
    );
    assert_eq!(
        send("resolveDslData", json!([data, ".secret"]), 1)["error"]["code"],
        "CHAIN_FORBIDDEN"
    );
    let cb = |_: &str, _: &str| panic!("callback");
    assert_eq!(resolveDslData(&data, "..", Some(&cb)), None);
    for path in [
        ".missing[-1]".into(),
        ".a".repeat(65),
        " ".repeat(2049),
        format!(".{}", "x".repeat(513)),
        "[@x='a']".repeat(33),
    ] {
        assert_eq!(
            send("resolveDslData", json!([{}, path]), 1)["error"]["code"],
            "INVALID_PATH"
        );
    }
}
#[test]
fn abi_arguments() {
    assert_eq!(dslens_abi_version(), 1);
    let mut out = DslensBuffer::default();
    unsafe {
        assert_eq!(dslens_execute_v1(ptr::null(), 0, ptr::null_mut()), -1);
        assert_eq!(dslens_execute_v1(ptr::null(), 1, &mut out), -1);
        assert_eq!(dslens_execute_v1(ptr::null(), 0, &mut out), 2);
        dslens_free_v1(&mut out);
        dslens_free_v1(ptr::null_mut());
    }
}

#[test]
fn json_profiles() {
    for source in [
        include_str!("../../../tests/conformance/selectors-v3.json"),
        include_str!("../../../tests/conformance/selectors-v4.json"),
        include_str!("../../../tests/conformance/selectors-v4-text.json"),
        include_str!("../../../tests/conformance/selectors-v4-occurrences.json"),
        include_str!("../../../tests/conformance/selectors-v4-regex.json"),
        include_str!("../../../tests/conformance/selectors-v4-formats.json"),
    ] {
        let v: Value = serde_json::from_str(source).unwrap();
        let data = &v["data"];
        for c in v["cases"].as_array().unwrap() {
            let path = c["path"].as_str().unwrap();
            assert_eq!(
                json!(resolveDslData(data, path, None)),
                c["expected"],
                "{path}"
            );
            assert_eq!(
                send("resolveDslData", json!([data, path]), 0)["value"],
                c["expected"],
                "{path}"
            );
        }
        for path in v["invalid"].as_array().unwrap() {
            assert_eq!(
                send("resolveDslData", json!([data, path]), 1)["error"]["code"],
                "INVALID_PATH"
            );
        }
    }
}

#[test]
fn order_identity_and_limits() {
    let data = json!({"z":1,"a":2,"b":{"z":1,"a":0},"constructor":"blocked"});
    for (path, expected) in [
        ("all(..z)", "[1,1]"),
        ("all(.[\"b\"][*])", "[1,0]"),
        ("all(.[\"b\"])", "[{\"a\":0,\"z\":1}]"),
        ("all(.[\"constructor\"])", "[]"),
        ("exists(.absent)", "false"),
        ("count([*])", "3"),
        ("first([*])", "1"),
    ] {
        assert_eq!(
            resolveDslData(&data, path, None).as_deref(),
            Some(expected),
            "{path}"
        );
    }
    let tree = json!({"x":{"x":{"v":1}}});
    assert_eq!(
        resolveDslData(&tree, "count(..x..v)", None).as_deref(),
        Some("1")
    );
    let numeric = json!([1, 2, 3, 4, "5", null]);
    for (op, expected) in [
        ("<", "[1]"),
        ("<=", "[1,2]"),
        (">", "[3,4]"),
        (">=", "[2,3,4]"),
        ("=", "[2]"),
        ("!=", "[1,3,4,\"5\",null]"),
    ] {
        assert_eq!(
            resolveDslData(&numeric, &format!("all([?(@{op}2)])"), None).as_deref(),
            Some(expected)
        );
    }
    for path in [
        "all(.absent[-1])",
        "all(.absent[?(@=1e3)])",
        "[?(@=01)]",
        "[?(@=1.)]",
        "all(.x)tail",
        "count(all(.x))",
        "[?(@=[])]",
    ] {
        assert_eq!(
            send("resolveDslData", json!([{}, path]), 1)["error"]["code"],
            "INVALID_PATH"
        );
    }
    let seq = vec![0; 1024];
    assert_eq!(
        resolveDslData(&json!(seq), "count([*])", None).as_deref(),
        Some("1024")
    );
    for (node, path) in [
        (json!(vec![0; 1025]), "count([*])"),
        (json!(vec![0; 10001]), "count(..absent)"),
        ((0..33).fold(Value::Null, |v, _| json!([v])), "all(..x)"),
    ] {
        assert_eq!(
            send("resolveDslData", json!([node, path]), 1)["error"]["code"],
            "INVALID_PATH"
        );
    }
}

#[test]
fn nested_filters() {
    let data = json!([{"rows":[{"x":1},{"x":0}],"id":3},{"id":4}]);
    assert_eq!(
        resolveDslData(&data, "[?(@.rows[?(@.x=1)])].id", None).as_deref(),
        Some("3")
    );
    for (n, status) in [(32, 0), (33, 1)] {
        let query = format!("{}{}", "[?(@".repeat(n), ")]".repeat(n));
        send("resolveDslData", json!([[1], query]), status);
    }
}

#[test]
fn regex_guards() {
    let path = r#"all([?(regex(@,"^a+$",""))])"#;
    for data in [
        json!(["a", "a".repeat(10_000)]),
        json!(vec!["a".repeat(600); 10]),
    ] {
        let err = send("resolveDslData", json!([data, path]), 1);
        assert_eq!(err["error"]["code"], "REGEX_LIMIT");
        assert_eq!(err["error"]["position"], 7);
    }
    for pattern in ["(a+)+$", "x*y*", "a{10000}", "a?a?a?a?a?a?a?", "segredo["] {
        let path = format!(r#"  count(.items[?(regex(@.n,"{pattern}",""))])"#);
        let err = send("resolveDslData", json!([{}, path]), 1);
        assert_eq!(err["error"]["code"], "INVALID_PATH");
        assert_eq!(err["error"]["position"], path.find("regex(").unwrap());
        assert!(!err.to_string().contains("segredo"));
    }
    assert_eq!(
        resolveDslData(&json!(["a", "aa", "x"]), path, None).as_deref(),
        Some("[\"a\",\"aa\"]")
    );
}

#[test]
fn projection_bounds() {
    let data = json!([{"a":1,"b":2},{"a":null},{"a":3}]);
    assert_eq!(
        resolveDslData(&data, "all([?(@.a)]->name[?(@='a')])", None).as_deref(),
        Some("[\"a\",\"a\",\"a\"]")
    );
    for path in [
        "[?(!!@.a)]->value",
        "[?(@)]->name",
        "[?(@[0])]->name",
        "[?(@..a)]->value",
    ] {
        assert_eq!(
            send("resolveDslData", json!([data, path]), 1)["error"]["code"],
            "INVALID_PATH"
        );
    }
    let large = json!(vec![json!({"a":true}); 1025]);
    assert_eq!(
        send("resolveDslData", json!([large, "count([?(@.a)]->name)"]), 1)["error"]["code"],
        "INVALID_PATH"
    );
}

#[test]
fn diagnostics() {
    let cases: Value = serde_json::from_str(include_str!(
        "../../../tests/conformance/selectors-v4-diagnostics.json"
    ))
    .unwrap();
    for case in cases.as_array().unwrap() {
        let path = case["path"].as_str().unwrap();
        let report = std::cell::RefCell::new(Vec::new());
        let cb = |message: &str, level: &str| {
            report
                .borrow_mut()
                .push((message.to_owned(), level.to_owned()))
        };
        assert_eq!(resolveDslData(&Value::Null, path, Some(&cb)), None);
        assert_eq!(
            *report.borrow(),
            vec![(
                format!("INVALID_PATH select {}", case["position"]),
                "error".to_owned()
            )],
            "{path}"
        );
        let r = send("resolveDslData", json!([{}, path]), 1);
        assert_eq!(r["error"]["position"], case["position"]);
        assert!(!r.to_string().contains("secret"));
    }
    let path = r#"  count([?(regex(@,"[",""))])   "#;
    let r = send("resolveDslData", json!([{}, path]), 1);
    assert_eq!(r["error"]["position"], path.find("regex(").unwrap());
}

fn xml_request(xml: &str, path: &str, status: u8) -> Value {
    let bytes =
        serde_json::to_vec(&json!({"operation":"resolveDslData","format":"xml","args":[xml,path]}))
            .unwrap();
    compare(&bytes, status)
}

#[test]
fn xml_catalog() {
    let v: Value = serde_json::from_str(include_str!(
        "../../../tests/conformance/selectors-v4-xml.json"
    ))
    .unwrap();
    let xml = v["xml"].as_str().unwrap();
    for c in v["cases"].as_array().unwrap() {
        let path = c["path"].as_str().unwrap();
        assert_eq!(
            json!(resolveDslData(dslens::Data::Xml(xml), path, None)),
            c["expected"],
            "{path}"
        );
        assert_eq!(xml_request(xml, path, 0)["value"], c["expected"], "{path}");
    }
    for path in v["invalid"].as_array().unwrap() {
        assert_eq!(
            xml_request(xml, path.as_str().unwrap(), 1)["error"]["code"],
            "INVALID_PATH"
        );
    }
}

/// Exercita o mesmo recorte público na biblioteca, CLI e ABI nos dois formatos nativos.
#[test]
fn public_samples() {
    let catalog: Value =
        serde_json::from_str(include_str!("../../../tests/conformance/public-data.json")).unwrap();
    let data: Value = serde_json::from_str(include_str!(
        "../../../tests/real-data-sample-json/usgs.json"
    ))
    .unwrap();
    let xml = include_str!("../../../tests/real-data-sample-xml/mars.xml");
    for format in ["json", "xml"] {
        let sample = catalog["samples"]
            .as_array()
            .unwrap()
            .iter()
            .find(|s| s["format"] == format)
            .unwrap();
        let cases = sample["cases"].as_array().unwrap();
        assert!(cases.len() >= 8);
        for case in cases {
            let path = case["path"].as_str().unwrap();
            let (direct, envelope) = if format == "json" {
                (
                    resolveDslData(&data, path, None),
                    send("resolveDslData", json!([data, path]), 0),
                )
            } else {
                (
                    resolveDslData(dslens::Data::Xml(xml), path, None),
                    xml_request(xml, path, 0),
                )
            };
            assert_eq!(json!(direct), case["expected"], "{}", case["id"]);
            assert_eq!(envelope["value"], case["expected"], "{}", case["id"]);
        }
    }
}

#[test]
fn xml_limits() {
    for xml in [
        "",
        "<a>",
        "<html/>",
        "<!DOCTYPE a><a/>",
        "<!DOCTYPE a [<!ENTITY x 'secret'>]><a>&x;</a>",
        "<!DOCTYPE a SYSTEM 'file:///secret'><a/>",
        "<a>&missing;</a>",
    ] {
        let r = xml_request(xml, ".x", 1);
        assert_eq!(r["error"]["code"], "PARSE_FAILED", "{xml}");
        assert!(!r.to_string().contains("secret"));
    }
    assert_eq!(
        xml_request("<a>", ".x[-1]", 1)["error"]["code"],
        "INVALID_PATH"
    );
    assert_eq!(
        xml_request("<a>one<![CDATA[two]]>&amp;<b>3</b></a>", ".text()", 0)["value"],
        "onetwo&3"
    );
    let many = format!("<a>{}</a>", "<v/>".repeat(1025));
    assert_eq!(
        xml_request(&many, "count(.v)", 1)["error"]["code"],
        "INVALID_PATH"
    );
    let excess = format!("<a>{}</a>", "<v/>".repeat(10_001));
    assert_eq!(
        xml_request(&excess, ".missing", 1)["error"]["code"],
        "PARSE_FAILED"
    );
    let deep = format!("{}x{}", "<a>".repeat(34), "</a>".repeat(34));
    assert_eq!(
        xml_request(&deep, ".text()", 1)["error"]["code"],
        "INVALID_PATH"
    );
    assert_eq!(
        xml_request("<a><b><c id='z'/></b></a>", "..@id", 0)["value"],
        "z"
    );
    assert_eq!(
        xml_request("<a><b><c id='z'/></b></a>", "count(..c)", 0)["value"],
        "1"
    );
}

#[test]
fn xml_explicit() {
    let xml = "<doc><var>ok</var></doc>";
    assert_eq!(send("resolveDslData", json!([xml, ""]), 0)["value"], xml);
    assert_eq!(xml_request(xml, ".var", 0)["value"], "ok");
    for input in [
        json!({"operation":"resolveDslData","format":"xml","args":[{},""]}),
        json!({"operation":"hasParserExpression","format":"xml","args":["plain"]}),
        json!({"operation":"resolveDslData","format":"html","args":[xml,""]}),
    ] {
        compare(&serde_json::to_vec(&input).unwrap(), 2);
    }
}

/// Os pedidos públicos passam pelo núcleo, pela CLI e pela ABI com os mesmos bytes.
#[test]
fn documented_requests() {
    let guide = include_str!("../../../docs/rust.md").replace("\r\n", "\n");
    let examples: Vec<_> = guide
        .split("```json\n")
        .skip(1)
        .map(|block| block.split_once("\n```").unwrap().0)
        .collect();
    assert_eq!(examples.len(), 2);
    let data = json!({"name": "DSLens"});
    for (index, args) in [json!([data, ".name"]), json!([{}, "[x]"])]
        .iter()
        .enumerate()
    {
        let raw = examples[index].as_bytes();
        let request: Value = serde_json::from_slice(raw).unwrap();
        assert_eq!(request, json!({"operation":"resolveDslData","args":args}));
        let reply = compare(raw, index as u8);
        assert_eq!(reply["metadata"]["network"], false);
        if index == 0 {
            assert_eq!(reply["value"], "DSLens");
        } else {
            assert_eq!(reply["error"]["code"], "INVALID_PATH");
        }
    }
    let invalid = std::cell::Cell::new(false);
    let on_error =
        |msg: &str, level: &str| invalid.set(msg == "INVALID_PATH select 1" && level == "error");
    assert_eq!(resolveDslData(&json!({}), "[x]", Some(&on_error)), None);
    assert!(invalid.get());
}
