// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Regressões de identidade em consultas sobrepostas e de filtros após seleção escalar.
use dslens::{Data, execute, resolveDslData};
use serde_json::{Value, json};

fn check(xml: &str, path: &str, want: Value) {
    let expected = want.to_string();
    assert_eq!(
        resolveDslData(Data::Xml(xml), path, None).as_deref(),
        Some(expected.as_str()),
        "{path}"
    );
    let req = json!({"operation":"resolveDslData","format":"xml","args":[xml,path]});
    let (status, body) = execute(&serde_json::to_vec(&req).unwrap());
    assert_eq!(status, 0, "{path}");
    let response: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(response["value"], expected, "{path}");
}

#[test]
fn recursive_attribute_identity() {
    let xml =
        r#"<r xmlns:q="urn:q"><x><x id="z" q:id="a"/><x id="z" q:id="a"/></x><x id="t"/></r>"#;
    check(xml, "all(..x..@id)", json!(["z", "z", "t"]));
    check(xml, "all(..x..@{urn:q}id)", json!(["a", "a"]));
    check(xml, "all(..x..@id[?(@='z')])", json!(["z", "z"]));
    check(xml, "all(..x..@id[?(!(@='z'))])", json!(["t"]));
}

#[test]
fn scalar_filters() {
    let xml = r#"<d><x><x id="z">ok</x></x><x id="x">erro</x><x id=""/></d>"#;
    check(xml, "all(..x.@id[?(@='z')])", json!(["z"]));
    check(xml, "all(..x.@id[?(@='')])", json!([""]));
    check(xml, "all(..x.text()[?(@='ok')])", json!(["ok", "ok"]));
    check(
        xml,
        "all(..x.text()[?(regex(@,'^OK$','i'))])",
        json!(["ok", "ok"]),
    );
    check(
        xml,
        "all(..x.@id[?(token(name(@),'id'))]->name)",
        json!(["id", "id", "id"]),
    );
    check(
        xml,
        "all(..x[?(@.@id)]->value[?(literal(@,'x'))])",
        json!(["x"]),
    );
    check(xml, "all(..x.@id.text()[?(!@)])", json!([]));
}
