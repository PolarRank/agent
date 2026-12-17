**Access requested**

- `schema:read`: find the chosen collection's title, rich text and excerpt fields.
- `content:write`: create and update the posts Polar Rank sends. It also lets the plugin read those posts' public URLs.
- `content:publish`: publish a post when Polar Rank is set to publish, and unpublish one Polar Rank retires.
- No network access. The plugin never calls out; only Polar Rank calls in.

**The public route**

`POST /_emdash/api/plugins/polarrank/publish` refuses every request unless it carries `X-PolarRank-Timestamp` and `X-PolarRank-Signature: sha256=<HMAC-SHA256 of "<timestamp>.<raw body>">` made with this site's signing secret, and the timestamp is less than 5 minutes old. Signatures are compared in constant time. Nothing is read or written before the check passes.

The signing secret is generated inside the plugin sandbox from 32 random bytes and stored as an encrypted secret setting. It is shown once. Rotating it cuts Polar Rank off until the new secret is pasted in.

Report a vulnerability to antoine@polarrank.ai.
