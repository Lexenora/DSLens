/* Origem: https://github.com/Lexenora/DSLens | JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/
 * Uso, cópia e distribuição sob MPL-2.0. RCF de distribuição §5. */
import { publish } from './github.mjs';

// Somente o publicador oficial fornece o manifesto qualificado para a revisão do gatilho.
await publish(process.env, process.argv[2]);
