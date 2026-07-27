// Quick test of HTTP server only
const express = require('express');
const app = express();
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.listen(3001, () => console.log('TEST SERVER RUNNING ON 3001'));
// Force flush
setInterval(() => {}, 1000);
