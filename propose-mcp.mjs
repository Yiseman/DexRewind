// Prints a local project-scoped config. Does not change files or trust settings.
import {join} from 'node:path';import {realpathSync} from 'node:fs';
const path=realpathSync.native(join(import.meta.dirname,'goal','mcp.mjs'));
console.log('[mcp_servers.dexrewind]\ncommand = '+JSON.stringify(process.execPath)+'\nargs = ['+JSON.stringify(path)+']\nstartup_timeout_sec = 20\ntool_timeout_sec = 30');
