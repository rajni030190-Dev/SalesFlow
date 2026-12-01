import { Router, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';

const router = Router();

// Load OpenAPI JSON specification
const openApiSpecPath = path.resolve(__dirname, 'openapi.json');
let openApiSpec: any = null;

try {
  const fileContent = fs.readFileSync(openApiSpecPath, 'utf8');
  openApiSpec = JSON.parse(fileContent);
} catch (e) {
  console.error('Failed to load openapi.json:', e);
}

// 1. Raw OpenAPI Specification (JSON)
router.get('/openapi.json', (_req: Request, res: Response) => {
  if (!openApiSpec) {
    return res.status(500).json({ error: 'OpenAPI specification unavailable' });
  }
  res.setHeader('Content-Type', 'application/json');
  return res.json(openApiSpec);
});

// 2. Interactive Swagger UI Explorer
router.get('/', (_req: Request, res: Response) => {
  // Relax CSP on docs page to allow Swagger UI scripts/styles from CDN
  res.removeHeader('Content-Security-Policy');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>SalesFlow CRM – API Documentation & Interactive Explorer</title>
  <link rel="stylesheet" type="text/css" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <link rel="icon" type="image/png" href="https://unpkg.com/swagger-ui-dist@5/favicon-32x32.png" sizes="32x32" />
  <style>
    html { box-sizing: border-box; overflow: -moz-scrollbars-vertical; overflow-y: scroll; }
    *, *:before, *:after { box-sizing: inherit; }
    body { margin:0; background: #0f172a; font-family: sans-serif; }
    .topbar { display: none !important; }
    .swagger-ui { color: #f8fafc; }
    .swagger-ui .info .title { color: #f8fafc; }
    .swagger-ui .info p, .swagger-ui .info li { color: #94a3b8; }
    .swagger-ui .scheme-container { background: #1e293b; box-shadow: none; border-bottom: 1px solid #334155; }
    .swagger-ui .opblock-tag { color: #e2e8f0; border-bottom: 1px solid #334155; }
    .swagger-ui .opblock { border-radius: 8px; box-shadow: none; }
    .swagger-ui section.models { border-radius: 8px; border: 1px solid #334155; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js" charset="UTF-8"> </script>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-standalone-preset.js" charset="UTF-8"> </script>
  <script>
    window.onload = function() {
      window.ui = SwaggerUIBundle({
        url: "/api/v1/docs/openapi.json",
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],
        plugins: [
          SwaggerUIBundle.plugins.DownloadUrl
        ],
        layout: "StandaloneLayout"
      });
    };
  </script>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html');
  return res.send(html);
});

export default router;
