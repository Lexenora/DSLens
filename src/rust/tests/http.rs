// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
//! Servidor local com uma única conexão por ensaio, sem DNS ou serviços externos.
#![cfg(feature = "http")]
use dslens::{Cancellation, execute, resolve_cancellable};
use serde_json::{Value, json};
use std::{
    io::{Read, Write},
    net::TcpListener,
    thread,
    time::{Duration, Instant},
};

fn start() -> (TcpListener, String) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    listener.set_nonblocking(true).unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    (listener, origin)
}

fn serve(
    listener: TcpListener,
    reply: String,
    delay: u64,
    signal: Option<Cancellation>,
) -> thread::JoinHandle<String> {
    thread::spawn(move || {
        let until = Instant::now() + Duration::from_secs(5);
        let mut stream = loop {
            if let Ok((stream, _)) = listener.accept() {
                break stream;
            }
            assert!(Instant::now() < until, "Conexão ausente");
            thread::sleep(Duration::from_millis(2));
        };
        stream.set_nonblocking(false).unwrap();
        stream
            .set_read_timeout(Some(Duration::from_secs(3)))
            .unwrap();
        let mut raw = Vec::new();
        loop {
            let mut buf = [0; 2048];
            let n = stream.read(&mut buf).unwrap();
            assert!(n > 0);
            raw.extend_from_slice(&buf[..n]);
            if let Some(i) = raw.windows(4).position(|s| s == b"\r\n\r\n") {
                let head = String::from_utf8_lossy(&raw[..i]).to_ascii_lowercase();
                let length = head
                    .lines()
                    .find_map(|s| s.strip_prefix("content-length: "))
                    .unwrap_or("0")
                    .parse::<usize>()
                    .unwrap();
                if raw.len() >= i + 4 + length {
                    break;
                }
            }
        }
        if let Some(signal) = signal {
            signal.cancel()
        }
        thread::sleep(Duration::from_millis(delay));
        let _ = stream.write_all(reply.as_bytes());
        if reply.contains("Content-Length: 900000") {
            // O servidor retém o corpo até observar o fechamento do transporte.
            let mut b = [0; 1];
            match stream.read(&mut b) {
                Ok(0) => (),
                Err(e)
                    if matches!(
                        e.kind(),
                        std::io::ErrorKind::ConnectionReset | std::io::ErrorKind::ConnectionAborted
                    ) =>
                {
                    ()
                }
                x => panic!("stream não encerrado {x:?}"),
            }
        }
        assert!(listener.accept().is_err());
        String::from_utf8(raw).unwrap()
    })
}

fn expression(origin: &str, request: Value, path: &str) -> String {
    format!("${{\"{origin}/data\";request={request}}}{path}")
}
fn run(text: &str, opts: Value, status: u8) -> Value {
    let input = json!({"operation":"resolveParserExpression","args":[text,opts]});
    let (code, bytes) = execute(&serde_json::to_vec(&input).unwrap());
    let result: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(code, status, "{result}");
    result
}

#[test]
fn logical_head() {
    for (status, path, want) in [
        (404, ".status", Some("404")),
        (405, ".status", Some("405")),
        (501, ".status", Some("501")),
        (200, ".headers.[\"x-test\"]", Some("1, 2")),
        (200, ".body", None),
        (200, ".headers.[\"set-cookie\"]", None),
        (200, ".headers.authorization", None),
        (200, ".url", Some("url")),
    ] {
        let (listener, origin) = start();
        let server = serve(
            listener,
            format!(
                "HTTP/1.1 {status} Test\r\nX-Test: 1\r\nX-Test: 2\r\nSet-Cookie: secret\r\nAuthorization: secret\r\nContent-Length: 900000\r\n\r\n"
            ),
            0,
            None,
        );
        let text = expression(&origin, json!({"method":"HEAD","query":{"page":2}}), path);
        let r = run(&text, json!({"allowedOrigin":origin,"timeoutMs":2000}), 0);
        assert!(
            server
                .join()
                .unwrap()
                .starts_with("HEAD /data?page=2 HTTP/1.1")
        );
        if want == Some("url") {
            assert_eq!(r["value"], format!("{origin}/data"))
        } else {
            assert_eq!(r["value"], json!(want))
        }
        assert_eq!(
            r["metadata"]["warning"] == "HEAD_UNAVAILABLE",
            matches!(status, 405 | 501)
        );
        assert!(!r.to_string().contains("secret"));
    }
}

#[test]
fn private_head() {
    for path in [".status", ".headers.[\"x-key\"]", ".body"] {
        let (listener, origin) = start();
        let server = serve(
            listener,
            "HTTP/1.1 200 OK\r\nX-Key: private\r\nContent-Length: 900000\r\n\r\nunexpected".into(),
            0,
            None,
        );
        let text = expression(
            &origin,
            json!({"method":"HEAD","headers":{"X-Key":{"env":"K"}},"body":{"encoding":"json","value":{"id":7}}}),
            path,
        );
        let r = run(
            &text,
            json!({"allowedOrigin":origin,"allowPost":true,"env":{"K":"private"},"timeoutMs":2000}),
            0,
        );
        let wire = server.join().unwrap();
        assert!(wire.starts_with("POST /data HTTP/1.1"));
        assert!(wire.to_lowercase().contains("x-key: private"));
        assert!(wire.ends_with(r#"{"id":7}"#));
        assert!(!r.to_string().contains("private"));
        if path == ".status" {
            assert_eq!(r["value"], "200")
        } else {
            assert!(r["value"].is_null())
        }
    }
}

#[test]
fn payloads() {
    for (request, mime, body, path, want, wire) in [
        (
            json!({}),
            "application/json",
            r#"{"key":"ok"}"#,
            ".key",
            "ok",
            "",
        ),
        (
            json!({"method":"POST","body":{"encoding":"form","value":{"x":"a b"}}}),
            "application/xml",
            "<a><v>12</v></a>",
            ".v",
            "12",
            "x=a+b",
        ),
        (
            json!({"method":"POST","body":{"encoding":"text","value":"hello"}}),
            "application/json",
            "[true]",
            "[0]",
            "true",
            "hello",
        ),
    ] {
        let (listener, origin) = start();
        let server = serve(
            listener,
            format!(
                "HTTP/1.1 200 OK\r\nContent-Type: {mime}\r\nContent-Length: {}\r\n\r\n{body}",
                body.len()
            ),
            0,
            None,
        );
        let text = expression(&origin, request, path);
        let r = run(&text, json!({"allowedOrigin":origin,"allowPost":true}), 0);
        let raw = server.join().unwrap();
        assert!(raw.ends_with(wire));
        assert!(raw.starts_with(if wire.is_empty() { "GET " } else { "POST " }));
        assert_eq!(r["value"], want);
    }
}

#[test]
fn before_effects() {
    let (listener, origin) = start();
    let opts = json!({"allowedOrigin":origin});
    for (req, path, options, expected) in [
        (
            json!({}),
            ".a",
            json!({"allowedOrigin":"http://example.test"}),
            "UNSUPPORTED_CAPABILITY",
        ),
        (
            json!({"method":"HEAD","headers":{"Authorization":"test"}}),
            ".status",
            opts.clone(),
            "UNSUPPORTED_CAPABILITY",
        ),
        (
            json!({"method":"POST"}),
            ".status",
            opts.clone(),
            "UNSUPPORTED_CAPABILITY",
        ),
        (
            json!({"method":"HEAD","headers":{"x":{"env":"NO"}}}),
            "[-1]",
            opts.clone(),
            "INVALID_PATH",
        ),
        (
            json!({"headers":{"Connection":"bad"}}),
            ".a",
            opts.clone(),
            "INVALID_EXPRESSION",
        ),
        (
            json!({"headers":{"X":"bad\nvalue"}}),
            ".a",
            opts.clone(),
            "INVALID_EXPRESSION",
        ),
        (
            json!({}),
            ".a",
            json!({"allowedOrigin":origin,"timeoutMs":0}),
            "INVALID_EXPRESSION",
        ),
    ] {
        let r = run(&expression(&origin, req, path), options, 1);
        assert_eq!(r["error"]["code"], expected);
        assert_eq!(r["metadata"]["network"], false);
    }
    let signal = Cancellation::default();
    signal.cancel();
    assert!(
        resolve_cancellable(
            &expression(&origin, json!({}), ".a"),
            opts.as_object().unwrap(),
            None,
            &signal
        )
        .is_none()
    );
    assert!(listener.accept().is_err());
}

#[test]
fn deadlines_and_redirects() {
    let (listener, origin) = start();
    let server = serve(listener, String::new(), 450, None);
    let text = expression(&origin, json!({"method":"HEAD"}), ".status");
    let r = run(&text, json!({"allowedOrigin":origin,"timeoutMs":200}), 1);
    assert_eq!(r["error"]["code"], "TIMEOUT");
    server.join().unwrap();

    let (listener, origin) = start();
    let signal = Cancellation::default();
    let server = serve(listener, String::new(), 100, Some(signal.clone()));
    let msg = std::cell::RefCell::new(String::new());
    let cb = |s: &str, _: &str| *msg.borrow_mut() = s.into();
    let text = expression(&origin, json!({"method":"HEAD"}), ".status");
    let r = resolve_cancellable(
        &text,
        json!({"allowedOrigin":origin}).as_object().unwrap(),
        Some(&cb),
        &signal,
    );
    assert_eq!(r, None);
    assert_eq!(&*msg.borrow(), "CANCELLED");
    server.join().unwrap();

    let (listener, origin) = start();
    let (other, next) = start();
    let server = serve(
        listener,
        format!("HTTP/1.1 307 Redirect\r\nLocation: {next}/x\r\nContent-Length: 0\r\n\r\n"),
        0,
        None,
    );
    let text = expression(&origin, json!({"method":"POST"}), ".status");
    let r = run(&text, json!({"allowedOrigin":origin,"allowPost":true}), 1);
    assert_eq!(r["error"]["code"], "FETCH_FAILED");
    server.join().unwrap();
    assert!(other.accept().is_err());
}
