const { httpPost } = require('../lib/http-post');
const expect = require('chai').expect;
const helper = require('../helper');
const config = require('../config');

describe('Testing getWork for btckpool', () => {

  const postBody = JSON.stringify({ jsonrpc: "2.0", method: "mnr_getWork", params: [], id:1 });

  const headers = [
    "Content-Type: application/json",
    `Content-Length: ${postBody.length}`,
    "Authorization: Basic dXNlcjpwYXNz",
    "Host: localhost:4444",
    "User-Agent: curl",
    "Accept: */*"
  ];

  const request = {
    host: config.rskd.url,
    port: config.rskd.rpcport,
    // All entries go out as one header line, as they did with node-libcurl.
    headers: [headers.join('; ')],
    // Btcpool uses HTTP/1.0, so the request line says HTTP/1.0 instead of the default HTTP/1.1.
    httpVersion: '1.0'
  };

  it('response looks ok', async function() {
    const response = await httpPost(request, postBody);

    const obj = JSON.parse(response.body);

    expect(response.statusCode).to.be.equal(200);
    expect(response.informationalResponses).to.equal(0);
    expect(response.headers).to.not.be.null;
    expect(response.httpVersion).to.equal('HTTP/1.1');
    expect(obj).to.have.property('result');
    expect(obj.result).to.have.property('blockHashForMergedMining');
    expect(helper.isHex(obj.result.blockHashForMergedMining)).ok;
    expect(obj.result).to.have.property('target');
    expect(helper.isHex(obj.result.target)).ok;
    expect(obj.result).to.have.property('feesPaidToMiner');
    expect(obj.result).to.have.property('notify');
    expect(typeof obj.result.notify).to.be.equal('boolean');
    expect(obj.result).to.have.property('parentBlockHash');
    expect(helper.isHex(obj.result.parentBlockHash)).ok;
  });
});
