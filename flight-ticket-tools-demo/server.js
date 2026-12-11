'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const flights = require('./api/flights');
const airports = require('./api/airports');
http.createServer(async (req, res) => {
  const route = req.url.split('?')[0];
  if (route === '/api/flights' || route === '/api/airports') {
    let body = '';
    for await (const part of req) {
      body += part;
      if (body.length > 5000) { res.writeHead(413); return res.end(); }
    }
    req.body = body;
    res.status = code => { res.statusCode = code; return res; };
    res.json = value => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value)); };
    return (route === '/api/flights' ? flights : airports)(req, res);
  }
  if (route === '/sw.js') {
    res.setHeader('Content-Type', 'text/javascript');
    return res.end(fs.readFileSync(path.join(__dirname, 'sw.js')));
  }
  if (route === '/' || route === '/index.html') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
  }
  res.writeHead(404); res.end('Not found');
}).listen(process.env.PORT || 3000);
