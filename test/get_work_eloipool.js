const expect = require('chai').expect;
const { httpPost } = require('../lib/http-post');
const helper = require('../helper');
const config = require('../config');

describe('Testing getWork for eloipool', () => {

  const postBody = JSON.stringify({ jsonrpc: "2.0", method: "mnr_getWork", params: [], id:1 });

  const headers = [
    "Content-Type: application/json",
    `Content-Length: ${postBody.length}`,
    "Host: localhost:4444",
    "Authorization: Basic Og==",
    "Accept-Encoding: identity",
    "User-Agent: AuthServiceProxy/0.1"
  ];

  const request = {
    host: config.rskd.url,
    port: config.rskd.rpcport,
    // All entries go out as one header line, as they did with node-libcurl.
    headers: [headers.join('; ')]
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
