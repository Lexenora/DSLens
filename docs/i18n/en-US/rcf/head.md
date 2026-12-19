# HTTP Metadata Resolution

[Português (Brasil)](../../../rcf/head.md) · **English (US)** · [Español](../../es/rcf/head.md)

## Declaration and Transport

The consumer MUST declare `"method":"HEAD"` in the same `request` object, positional or named, of §5.1 of the global RCF. The spelling, validation, and encoding of query, headers, environment references, and body follow v2. Explicit GET and POST retain their contracts, including return by body. The logical HEAD mode produces metadata only. [3242097]

The adapter MUST use the HTTP HEAD method with the public query when the request is equivalent to GET. The presence of body, secret reference, or header identified as sensitive by the prevailing policy requires an authorized POST for that destination. The adapter reuses the request classification and preserves parameters in the original channel. Hidden parameters never go to the URL. Explicit transport from an adapter only prevails when compatible with the classification and authorized intent. Lack of support or ambiguity preventing safe POST terminates the operation with a diagnostic. [3242097]

A compatible POST endpoint MUST accept the same payload as the corresponding POST and produce metadata only, preferring 204 when the status represents the actual result. Other codes, including errors, retain their meaning. Obtaining headers does not authorize repeating POST, changing origin with credential, or converting hidden data into query. For 405/501 in HEAD, the received status and headers remain available with a capability diagnostic. No second request is implied. [3242097]

## Observation and Security

After receiving headers, the adapter MUST capture status, final URL, and only headers observable per platform, CORS, and the secrecy policy. The indexable root contains a numeric `status`, a sanitized final `url`, and `headers` with ASCII lowercase names. `statusText` and `redirected` exist only when observable. Content-Type, Content-Length, and cache are accessible by the names actually exposed. Representation of repeated values follows the public combination of the transport and preserves their order when observable. An absent field remains absent. Server-controlled data are inert own values, including those with names coinciding with special properties. Malformed or prohibited headers are never reconstructed. [3242097]

Normal selectors MUST operate on this object without a payload parser. The body property is absent, regardless of status, suggested content, or length. An HTTP error received still allows selection of status and headers. Error before headers follows existing transport or timeout failures. Telemetry differentiates failure, deliberate absence, and termination after headers when observable, with sanitized duration and cause. Cache separates method, mode, and relevant options, respecting RCF §7 policy. [3242097]

The adapter MUST prefer HTTP HEAD or a POST endpoint that avoids generating a body. If data unexpectedly accompanies the response, close the stream exactly once upon receiving headers, via the native resource available or by AbortController coordinated with timeout and external cancellation. Intentional reading, retention, conversion, and exposure of body are prohibited. A deliberate interruption after capture does not invalidate the result. Only HTTP HEAD or a backend without content allows asserting absence of body on the wire. Local cancellation admits early byte delivery by the transport. [3242097]

## Compliance Examples

With fixture origin `https://example.invalid/items`, the expression `${"https://example.invalid/items";{"method":"HEAD"}}.status` reads the code. Adding `"query":{"page":1}` maintains HEAD and sends the query. The selector `.headers.["content-type"]` reads the exposed type. Adding `"body":{"encoding":"json","value":{"id":7}}` selects POST on the compatible test endpoint. Selection of status returns `204` if that is the status sent.

Vectors MUST include the above examples, 404 status with headers, absence of header blocked by CORS, 200 with body sent by mistake, stream cancelled without any read call, failure and timeout before headers, concurrent cancellation, and GET/POST controls in all declared environments. The backend documentation explicitly states capabilities, secrecy, status, and limits of the physical guarantee. [3242097]
