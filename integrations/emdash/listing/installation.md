1. Install **Polar Rank** from the plugin registry and approve its access: schema read, content write and publish, and one public route that only accepts signed requests.
2. Open **Plugins → Polar Rank**. Choose the collection for articles (it needs a title and a rich text field; `posts` is the default) and select **Generate signing secret**. Copy the secret; it is shown once.
3. In Polar Rank ([polarrank.ai](https://polarrank.ai)), open your site's **Connectors**, choose **EmDash**, and paste your site address and the signing secret. Polar Rank checks the connection before saving it.

New articles then arrive as drafts, or published if Polar Rank is set to publish. To cut the connection, rotate the secret or uninstall the plugin.
