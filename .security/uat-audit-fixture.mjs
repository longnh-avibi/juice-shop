import { createServer, request as sendToUat } from 'node:http'

const redirectPath = '/_qa/redirect'

createServer((request, response) => {
  const path = request.url.split('?', 1)[0]
  response.once('close', () => {
    console.log(JSON.stringify({
      method: request.method,
      path,
      status: response.headersSent ? response.statusCode : null
    }))
  })

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }

  if (!path.startsWith('/') || path.startsWith('//')) {
    response.writeHead(400).end()
    return
  }

  if (path === redirectPath) {
    response.writeHead(302, { Location: '/', 'X-Powered-By': 'qa-fixture' }).end()
    return
  }

  const upstream = sendToUat({
    hostname: 'juice-uat-upstream',
    port: 3000,
    path: request.url,
    method: request.method,
    headers: { ...request.headers, connection: 'close' }
  }, (result) => {
    response.writeHead(result.statusCode, { ...result.headers, connection: 'close' })
    result.on('error', () => response.destroy())
    result.pipe(response)
  })
  upstream.setTimeout(5000, () => upstream.destroy())
  upstream.on('error', () => {
    if (!response.headersSent) response.writeHead(502)
    response.end()
  })
  upstream.end()
}).listen(3000, '0.0.0.0')
