/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
/*! yaml · ISC
Copyright Eemeli Aro <eemeli@gmail.com>

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
*/
import { parseDocument } from 'yaml';

/** Apenas dados simples. A demo não expande aliases nem ativa tipos personalizados. */
export function asJSON(text: string): string {
  try {
    const doc = parseDocument(text, { schema: 'core', resolveKnownTags: false, logLevel: 'error' });
    if (doc.errors.length || doc.warnings.length) throw Error();
    const value = doc.toJS({ maxAliasCount: 0, mapAsMap: true });
    return JSON.stringify(value, (_, item: unknown) => {
      if (typeof item === 'number' && !Number.isFinite(item)) throw Error();
      if (!(item instanceof Map)) return item;
      for (const key of item.keys()) if (typeof key !== 'string') throw Error();
      return Object.fromEntries(item);
    });
  } catch {
    throw Error('Use YAML simples, com chaves textuais únicas, sem aliases ou tags personalizadas.');
  }
}
