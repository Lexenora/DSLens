import type * as Browser from '../browser.js';
import type { createPlugin } from './public.js';
/** Não substituir namespace incompatível ou executar propriedades de acesso. */
export declare function publishCore(version: string, browser: typeof Browser): boolean;
export declare function registerGlobal(version: string, create: typeof createPlugin): boolean;
//# sourceMappingURL=global.d.ts.map