'use strict';

// A minimal HTTP client for the JSON-RPC calls in these tests, built on node:net.
//
// The tests imitate the requests that mining pools send, so the bytes on the wire matter.
// This client writes the request exactly as node-libcurl 2.3.3 (the previous client) did:
// the request line (HTTP/1.1, or HTTP/1.0 for btcpool), then Host, Authorization (only
// when credentials are given), User-Agent and Accept, then the caller's header lines
// unchanged, then Content-Length. A default header is left out when the caller sends a
// header line with the same name. node:http cannot send an HTTP/1.0 request line and always
// adds a Connection header, so it cannot reproduce these requests.
//
// It needs no native module, so npm installs nothing to compile, and it runs on Node 12 and
// on current Node releases.

const net = require('net');

const DEFAULT_USER_AGENT = 'node-libcurl/2.3.3';

function headerName(line) {
  const colon = line.indexOf(':');
  return (colon < 0 ? line : line.slice(0, colon)).trim().toLowerCase();
}

function buildRequest(options, body) {
  const customNames = new Set(options.headers.map(headerName));
  const lines = [`POST / HTTP/${options.httpVersion || '1.1'}`];
  const addDefault = (name, value) => {
    if (!customNames.has(name.toLowerCase())) {
      lines.push(`${name}: ${value}`);
    }
  };

  addDefault('Host', `${options.host}:${options.port}`);
  if (options.auth) {
    addDefault('Authorization', `Basic ${Buffer.from(options.auth).toString('base64')}`);
  }
  addDefault('User-Agent', DEFAULT_USER_AGENT);
  addDefault('Accept', '*/*');
  options.headers.forEach((line) => lines.push(line));
  addDefault('Content-Length', Buffer.byteLength(body));

  return Buffer.concat([Buffer.from(lines.join('\r\n') + '\r\n\r\n', 'latin1'), Buffer.from(body)]);
}

// Parses one response head ("HTTP/1.1 200 OK" plus header lines).
function parseHead(head) {
  const lines = head.split('\r\n');
  const status = /^(HTTP\/\d\.\d) (\d{3})/.exec(lines[0]);
  if (!status) {
    throw new Error(`Malformed HTTP status line: ${lines[0]}`);
  }
  const headers = {};
  lines.slice(1).forEach((line) => {
    const colon = line.indexOf(':');
    if (colon > 0) {
      headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
    }
  });
  return { httpVersion: status[1], statusCode: Number(status[2]), headers };
}

// Decodes a complete chunked body, or returns null while more bytes are needed.
function decodeChunked(buffer) {
  const parts = [];
  let offset = 0;
  for (;;) {
    const lineEnd = buffer.indexOf('\r\n', offset);
    if (lineEnd < 0) {
      return null;
    }
    const size = parseInt(buffer.slice(offset, lineEnd).toString('latin1'), 16);
    if (Number.isNaN(size)) {
      throw new Error('Malformed chunked response body');
    }
    if (size === 0) {
      return buffer.indexOf('\r\n\r\n', lineEnd) < 0 ? null : Buffer.concat(parts);
    }
    const chunkStart = lineEnd + 2;
    if (buffer.length < chunkStart + size + 2) {
      return null;
    }
    parts.push(buffer.slice(chunkStart, chunkStart + size));
    offset = chunkStart + size + 2;
  }
}

/**
 * Sends one POST request and resolves with the final response.
 *
 * @param {object} options
 * @param {string} options.host host name, also used in the default Host header
 * @param {number} options.port TCP port
 * @param {string[]} options.headers header lines, such as "Content-Type: application/json"
 * @param {string} [options.auth] "user:password" for HTTP basic authentication
 * @param {string} [options.httpVersion] "1.1" (default) or "1.0"
 * @param {string} body request body
 * @returns {Promise<{statusCode: number, httpVersion: string, headers: object, body: string,
 *   informationalResponses: number}>} httpVersion is the server's, such as "HTTP/1.1".
 *   informationalResponses counts the 1xx responses received before the final one.
 */
function httpPost(options, body) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: options.host, port: options.port });
    let buffer = Buffer.alloc(0);
    let response = null;
    let informationalResponses = 0;
    let settled = false;

    const finish = (error, result) => {
      if (settled) {
        return;
      }
      settled = true;
      socket.destroy();
      if (error) {
        reject(error);
      } else {
        resolve(result);
      }
    };

    const complete = (bodyBuffer) => finish(null, Object.assign({}, response, {
      body: bodyBuffer.toString('utf8'),
      informationalResponses,
    }));

    const tryComplete = () => {
      while (!response) {
        const headEnd = buffer.indexOf('\r\n\r\n');
        if (headEnd < 0) {
          return;
        }
        const head = parseHead(buffer.slice(0, headEnd).toString('latin1'));
        buffer = buffer.slice(headEnd + 4);
        if (head.statusCode >= 100 && head.statusCode < 200) {
          informationalResponses += 1;
        } else {
          response = head;
        }
      }
      if (/chunked/i.test(response.headers['transfer-encoding'] || '')) {
        const decoded = decodeChunked(buffer);
        if (decoded) {
          complete(decoded);
        }
      } else if (response.headers['content-length'] !== undefined) {
        const length = Number(response.headers['content-length']);
        if (buffer.length >= length) {
          complete(buffer.slice(0, length));
        }
      }
      // Otherwise the body ends when the server closes the connection.
    };

    socket.on('connect', () => socket.write(buildRequest(options, body)));
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      try {
        tryComplete();
      } catch (error) {
        finish(error);
      }
    });
    socket.on('end', () => {
      if (response && response.headers['content-length'] === undefined
          && !/chunked/i.test(response.headers['transfer-encoding'] || '')) {
        complete(buffer);
      } else {
        finish(new Error(`Connection to ${options.host}:${options.port} closed before the response ended`));
      }
    });
    socket.on('error', (error) => finish(error));
  });
}

module.exports = {
  httpPost,
};
