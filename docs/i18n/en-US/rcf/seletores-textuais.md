# Text selectors and projection

[Português (Brasil)](../../../rcf/seletores-textuais.md) · **English (US)** · [Español](../../es/rcf/seletores-textuais.md)

## Grammar extension

Additional profile v4 MUST preserve all valid expressions and their results from profiles v1–v3. In a `[?(...)]` filter it retains existence and scalar comparators and adds the closed predicates `literal(operando, texto)`, `token(operando, texto)`, `regex(operando, padrão, flags)` and prefix negation `!`. Text arguments use delimited selector strings. `!` covers an entire predicate or parenthesized group, including comparisons and existence tests. User functions, arithmetic and code evaluation remain outside the grammar. [PENDENTE-CODIGO]

An operand MUST be `@` with a relative path (possibly empty), `name(@caminho)` for the member, attribute or element name, or `value(@caminho)` for its value. References retain node owner and identity. A multivalued operand matches if any eligible value satisfies the predicate. Negation inverts the final result even when no value exists. Existence distinguishes absence, null and empty string. Text predicates apply only to text or, in token mode, text members of sequences. Incompatible types known from the expression yield diagnostics. Heterogeneous values visited are never coerced. Names and values are explicit directions. [PENDENTE-CODIGO]

## Matching

Literal comparisons MUST search for the exact case-sensitive character sequence without implicit Unicode normalization. In token mode names are whole identifiers and sequences compare each member by typed equality. For classes and strings the delimiters are ASCII space, tab, form feed, CR and LF. A token term is a nonempty unit without delimiters. Punctuation, hyphens, digits and Unicode characters introduce no inferred separators. For XML classes each delimited class is one unit. [PENDENTE-CODIGO]

A regex MUST be compiled once before traversal and applied only to the selected operand. Portable flags are the empty string and nonrepeating combinations of `i` and `m`. Each runtime declares its interoperable subset and rejects patterns, flags or constructs lacking proven equivalence in advance. The runner must use a native engine with an effective work limit or preemptive timeout. Without that guarantee the regex profile is unavailable with diagnostics. Checking the clock only after a blocking call violates the contract. Never rewrite regex as a literal or widen search scope. [PENDENTE-CODIGO]

| Predicate on value | lume | vagalume | botao lume ativo |
|---|---|---|---|
| literal, term lume | yes | yes | yes |
| token, term lume | yes | no | yes |
| regex, pattern ^lume$ | yes | no | no |

## Projection and cardinality

By default the filter MUST return the candidate item. A subsequent path step projects a JSON property, YAML key, XML attribute or text of the same owner, for example `.items[?(token(@.classe,"lume"))].id` and `.livro[?(literal(@.text(),"sol"))].@id`. Explicit projections `->item`, `->name` or `->value` immediately after the filter select the owner, name or value of the match respectively. `->item` permits negation and emits each candidate once. Occurrence projections require one unambiguous positive witness per occurrence and reject negation or predicates without identifiable origin with a compile-time diagnostic. To project a named property after negation use a relative step from the owner. [PENDENTE-CODIGO]

Evaluation MUST preserve visit order, cardinality, repeated values from different occurrences, paths, depth and namespaces. Previously selected identities follow structural profile rules. A missing projection emits zero nodes, null is an existing node and first/all/count/exists determine returns under §5.1.2. Property searches never ascend to ancestors or seek namesakes among siblings. Filtering preserves XML distinctions among tag names, attributes, children and text. [PENDENTE-CODIGO]

Query examples include `.items[?(literal(name(@.apelido),"lido"))]`, `.items[?(regex(@.nome,"^ana$","i"))].id`, `.items[?(!(@.id=7))]`, `.items[?(!literal(@.classe,"lume"))]`, `.items[?(!token(@.classe,"lume"))]`, `.items[?(!regex(@.nome,"^x",""))]` and `.items[?(!(@.opcional))]`. A YAML sequence of maps uses the same path as the equivalent JSON array. In XML, `.livro[?(token(@.@class,"lume"))].text()` selects text in the book itself. Selecting by value and appending `.id` returns the item's id even if a descendant has another id.

Expressions MUST be validated for direction, operands, flags, projection and precedence before traversal. The v3 depth, path, node, filter, result and size contracts extend to the complete query. Timeout and cancellation bound total work including regex. Reuse compiled patterns and tokenization within a query and project after matching. Diagnostics report position and operation without revealing data. Test empty/null/missing, special characters, numbers without coercion, substring versus token, whole names, namesakes, invalid flags and dense inputs without promising coverage for future data models. [PENDENTE-CODIGO]
