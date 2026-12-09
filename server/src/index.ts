import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { projects } from './project.js';
import { createRouter, errorHandler } from './routes.js';

const app = express();
app.use(express.json({ limit: '2mb' }));
// Each letter type has its own template, records, letters and uploads.
app.use('/api/appointment', createRouter(projects.appointment));
app.use('/api/invitation', createRouter(projects.invitation));
app.use('/api/reservation', createRouter(projects.reservation));

// In production (npm run build && npm start) the server also serves the built client.
const dist = path.resolve(process.cwd(), '../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}
app.use(errorHandler);

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => console.log(`API ready on http://localhost:${port}`));
