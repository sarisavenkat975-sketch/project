import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { getVotingSupportReply } from './server/aiSupport.js';
import {
    castVote,
    confirmOtp,
    getAuditReport,
    getElectionOverview,
    processRegistration,
    requestOtp,
    storePhotoCapture,
} from './server/smartVoteBackend.js';

const MAX_JSON_BODY_BYTES = 1024 * 512;

const readJsonBody = async (req) => {
    const chunks = [];
    let totalBytes = 0;
    for await (const chunk of req) {
        const safeChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        totalBytes += safeChunk.length;

        if (totalBytes > MAX_JSON_BODY_BYTES) {
            throw new Error('Request body exceeds the allowed size.');
        }

        chunks.push(safeChunk);
    }
    if (chunks.length === 0) {
        return {};
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
};
const sendJson = (res, statusCode, payload) => {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(JSON.stringify(payload));
};
const smartVoteApiPlugin = () => {
    const handleRequest = async (req, res, next) => {
        const pathname = req.url?.split('?')[0];

        if (!pathname?.startsWith('/api/')) {
            next();
            return;
        }
        try {
            if (req.method === 'GET' && pathname === '/api/election/overview') {
                sendJson(res, 200, await getElectionOverview());
                return;
            }

            if (req.method === 'GET' && pathname === '/api/election/audit') {
                sendJson(res, 200, await getAuditReport());
                return;
            }

            if (req.method !== 'POST') {
                sendJson(res, 405, { message: 'Method not allowed.' });
                return;
            }

            const body = await readJsonBody(req);

            if (pathname === '/api/registration/process') {
                sendJson(res, 200, await processRegistration(body));
                return;
            }
            if (pathname === '/api/verification/otp/request') {
                sendJson(res, 200, await requestOtp(body.voterId ?? '', body.sessionToken ?? ''));
                return;
            }
            if (pathname === '/api/verification/otp/confirm') {
                sendJson(res, 200, await confirmOtp(body.voterId ?? '', body.otp ?? '', body.sessionToken ?? ''));
                return;
            }
            if (pathname === '/api/verification/photo') {
                sendJson(res, 200, await storePhotoCapture(body.voterId ?? '', body.imageData ?? '', body.sessionToken ?? '', body.faceEmbedding ?? null));
                return;
            }
            if (pathname === '/api/votes/cast') {
                sendJson(res, 200, await castVote(body));
                return;
            }
            if (pathname === '/api/support/query') {
                sendJson(res, 200, await getVotingSupportReply(body.query ?? ''));
                return;
            }
            sendJson(res, 404, { message: 'SmartVote API route not found.' });
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'SmartVote API error.';
            sendJson(res, 400, { message });
        }
    };
    return {
        name: 'smartvote-api',
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                void handleRequest(req, res, next);
            });
        },
        configurePreviewServer(server) {
            server.middlewares.use((req, res, next) => {
                void handleRequest(req, res, next);
            });
        },
    };
};
export default defineConfig({
    server: {
        port: 3000,
        host: '0.0.0.0',
    },
    build: {
        chunkSizeWarningLimit: 700,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules/face-api.js')) {
                        return 'face-api';
                    }
                    if (id.includes('node_modules/recharts')) {
                        return 'charts';
                    }
                    if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) {
                        return 'react-vendor';
                    }
                    if (id.includes('node_modules/lucide-react')) {
                        return 'icons';
                    }
                    if (id.includes('node_modules/@google/genai')) {
                        return 'ai-support';
                    }

                    return undefined;
                },
            },
        },
    },
    plugins: [react(), smartVoteApiPlugin()],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, '.'),
        },
    },
});
