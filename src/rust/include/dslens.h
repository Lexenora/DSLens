// Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
#ifndef DSLENS_H_INCLUDED
#define DSLENS_H_INCLUDED
#include <stdint.h>
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif

typedef struct { uint8_t *data; size_t len; } DslensBuffer;
uint32_t dslens_abi_version(void);

/* ABI 1, convenção C. Um pedido JSON UTF-8 de até 1048576 bytes, sem
 * terminador. input válido e legível até o retorno, nulo só se len for zero.
 * out aponta para descritor alinhado {NULL,0}, exclusivo e sem sobreposição.
 * Reentrante com buffers independentes. Não altere data nem len no retorno.
 * 0 sucesso, 1 resolução, 2 uso (inclusive excesso de tamanho), com envelope
 * JSON em data[0..len). -1 argumentos inválidos, -2 falha interna sem resposta.
 * O chamador garante validade e duração dos ponteiros.
 */
int32_t dslens_execute_v1(const uint8_t *input, size_t len, DslensBuffer *out);
/* Libere uma vez pela mesma biblioteca. Zera o descritor. Aceita NULL e vazio.
 * Nunca libere uma cópia nem use a resposta depois da liberação. */
void dslens_free_v1(DslensBuffer *out);
#ifdef __cplusplus
}
#endif
#endif
