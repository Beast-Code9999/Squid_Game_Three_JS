import { defineConfig, searchForWorkspaceRoot } from 'vite'
import { fileURLToPath } from 'node:url'

const sharedDir = fileURLToPath(new URL('../shared', import.meta.url))

export default defineConfig({
    resolve: {
        alias: {
            // Game rules and config shared with the server
            '@shared': sharedDir
        }
    },
    server: {
        fs: {
            // /shared sits outside the client folder
            allow: [searchForWorkspaceRoot(process.cwd()), sharedDir]
        }
    }
})
