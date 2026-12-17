# Mining integration tests

### Prerequisites

1. bitcoind
2. rsk node
3. Node.js 22.20.0 or later, with `npm`. `node-libcurl` downloads a prebuilt binary; if the download fails, it builds from source and needs a C++ toolchain, Python 3 and the libcurl development package (`libcurl4-openssl-dev` on Ubuntu)

### Running the tests

1. Verify the rsk node config has "server" enabled and "client" disabled. Both settings are present under the "miner" section
```
miner {
    server.enabled = true
    client.enabled = false
    minGasPrice = 0
}
```
2. Run bitcoind and the rsk node
3. Modify `config.json` to match the corresponding url, port and credentials for the bitcoind and rsk node instances
4. Run `btc-generate-blocks.sh` to generate blocks for the bitcoind instance (check the script if you need to change the node's credentials or url)
5. Run `npm install`
6. Run `npm test`


