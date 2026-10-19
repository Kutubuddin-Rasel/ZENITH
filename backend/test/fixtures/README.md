# Owned D3 storage fixture

The complete integration suite requires the existing PostgreSQL 17/pgvector and Redis fixtures plus an owned loopback S3-compatible service. It fails when this prerequisite is missing. No production endpoint or credentials are permitted.

Install the fixture package outside the repository, then run the launcher in its own terminal:

```sh
fixture_dir=$(mktemp -d /tmp/zenith-s3-package.XXXXXX)
npm install --prefix "$fixture_dir" --ignore-scripts --no-audit --no-fund s3rver@3.7.1
ZENITH_S3_FIXTURE_PACKAGE="$fixture_dir/node_modules/s3rver" node test/fixtures/s3.cjs
```

The launcher prints `TEST_S3_ENDPOINT`, `TEST_S3_BUCKET` and `TEST_S3_CONTROL`. Supply those three values when running `npm run test:fixtures -- integration` or `all`. The existing harness forwards only these explicit fixture settings into its cleared environment. E2E tests create their own controlled scanner peers; no production scanner is enabled.

The control file carries the fixture identity and endpoint. Tests reject unrelated files and symlinks before injecting write/delete failures. Stop the launcher with Ctrl-C after testing; it closes owned connections and removes only its newly created temporary directory. Remove the explicitly created package directory when no longer needed.

This emulator checks SDK byte transfer, private fixture admission and compensation behavior. Its partial SigV4 implementation cannot qualify production S3 policies, conditional writes, Cloudinary, CDN controls, signed capabilities or malware detection efficacy. D-15 production content/scanner approval remains unresolved.
