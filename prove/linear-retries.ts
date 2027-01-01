// One Linear issue, sent to Dreamshift's real webhook code by a stand-in for Linear. The stand-in follows Linear's
// documentation (linear.app/developers/webhooks): only a 200 counts, else again after 1 minute, 1 hour and 6 hours.
// The clock is moved instead of waiting. Starting a chat is counted, not done, so no agent runs.
import http from 'node:http';
import type { AddressInfo } from 'node:net';

const src = process.env.REPO!;
const webhooks = await import(`${src}/server/webhooks.ts`);
const routes = await import(`${src}/server/routes/webhooks.ts`);

const realNow = Date.now.bind(Date);
let moved = 0;
Date.now = () => realNow() + moved;

let chats = 0;
const { token } = webhooks.createWebhook(null, { name: 'Linear' });
const server = http.createServer((req, res) => {
  void routes.handleIncomingWebhook(req, res, new URL(req.url ?? '/', 'http://127.0.0.1'), {
    startTask: async () => ({ status: 201, body: { ok: true, taskId: `chat-${++chats}`, created: true } }),
  });
});
await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhook/${token}`;

const MIN = 60_000;
for (const [wait, label] of [[0, 'first delivery'], [MIN, '1 minute later'], [60 * MIN, '1 hour later'], [360 * MIN, '6 hours later']] as const) {
  moved += wait;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'linear-event': 'Issue', 'linear-delivery': '5d7a1c1e-0000-4000-8000-000000000001' },
    body: JSON.stringify({ action: 'create', data: { title: 'Fix login' }, url: 'https://linear.app/acme/issue/ACM-1' }),
  });
  const { taskId } = await r.json();
  console.log(`${label.padEnd(16)} answer ${r.status}, ${taskId}${r.headers.get('idempotent-replay') ? ' (first answer again)' : ' started'}`);
  if (r.status === 200) break;
}
console.log(`One Linear issue started ${chats} chat${chats === 1 ? '' : 's'}.`);
process.exit(0);
