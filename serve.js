const http = require('http');
const fs = require('fs');
const path = require('path');

const port = 3000;

const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];
  if (urlPath === '/download.png' || urlPath === '/favicon.ico') {
    const imgPath = path.join(__dirname, 'download.png');
    fs.readFile(imgPath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('Image not found');
      } else {
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=86400'
        });
        res.end(data);
      }
    });
    return;
  }

  const targetFile = fs.existsSync(path.join(__dirname, 'index.html'))
    ? path.join(__dirname, 'index.html')
    : path.join(__dirname, 'BioAttendPro_Merged.html');

  fs.readFile(targetFile, (err, data) => {
    if (err) {
      res.writeHead(500);
      res.end('Error loading application file: ' + err.message);
    } else {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(data);
    }
  });
});

server.listen(port, () => {
  console.log(`BioAttend Pro server active on http://localhost:${port}`);
});
