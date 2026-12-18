# PolarRank for Basecamp

Share an existing article with reviewers in one Basecamp Campfire. This local command sends the article title and a **Review in PolarRank** link. Everyone who can see the chat can see both, including any clients with access. Opening the article still requires access to the site in PolarRank.

You need Node.js 22 or newer, Git, and an existing PolarRank workspace with a titled article. There are no packages to install or servers to run.

## Preview an article

1. In [PolarRank Settings](https://polarrank.ai/app/settings), create a dedicated API key. Choose **Read only**. The key can read the entire workspace.
2. Open the article in PolarRank. Copy the UUID after `/articles/` in the address bar, leaving out any query string.
3. Run these commands in Bash or Zsh. Paste the API key at the hidden prompt and the article ID at the second prompt.

```sh
git clone https://github.com/PolarRank/agent.git
cd agent
printf 'PolarRank read-only API key > '
read -rs POLARRANK_API_KEY
printf '\nArticle ID > '
read -r ARTICLE_ID
export POLARRANK_API_KEY
node integrations/basecamp/share.mjs "$ARTICLE_ID"
```

Preview prints the title and the private review link locally. You can do this without Basecamp. Each run uses one [PolarRank API](https://polarrank.ai/docs) request, `GET /api/v1/articles/{article_id}`, with no article body requested. It never generates, edits, approves or publishes an article.

## Choose a Campfire

Ask a Basecamp administrator to open the intended project's Chat (Campfire), choose **Configure chatbots** from its menu, and add a chatbot named `PolarRank` or use an existing one. Leave the command URL blank when creating a posting-only chatbot.

Copy only the URL from Basecamp's example for posting a line to that room. The [Basecamp chatbot API](https://github.com/basecamp/bc-api/blob/master/sections/chatbots.md#get-a-chatbot) calls this field `lines_url`. The same chatbot has a different URL for each room. **Anyone with the URL can post as the chatbot.** Keep it and your API key out of chat, source files, screenshots and shell history.

The command accepts HTTPS on `3.basecamp.com` or `3.basecampapi.com`, with the path `/{account}/integrations/{key}/buckets/{project}/chats/{chat}/lines` or its `.json` form. Use the original URL without adding query parameters.

In the same terminal, enter the URL at the hidden prompt and preview again.

```sh
printf 'Campfire chatbot URL > '
read -rs BASECAMP_LINES_URL
printf '\n'
export BASECAMP_LINES_URL
node integrations/basecamp/share.mjs "$ARTICLE_ID"
```

Check the account, project and chat IDs against the intended room. Preview validates the URL locally without contacting Basecamp.

## Send one message

When the destination and title look right, run the command with `--send`. It fetches the current title again and [posts one line](https://github.com/basecamp/bc-api/blob/master/sections/chatbots.md#create-a-line) to the configured Campfire. Each successful run creates a new message.

```sh
node integrations/basecamp/share.mjs "$ARTICLE_ID" --send
```

The command reports success when Basecamp returns HTTP 201. If delivery is uncertain, check the room before trying again. The command never retries automatically or reads chat history.

Clear the session variables when finished.

```sh
unset POLARRANK_API_KEY BASECAMP_LINES_URL ARTICLE_ID
```

## Troubleshooting

- **PolarRank HTTP 401 or 404** — Check that the key is active and the article belongs to its workspace. Wait for queued or generating articles to finish.
- **Basecamp HTTP 404** — Have an administrator check the chatbot and copy the URL again from the intended room.
- **HTTP 429** — Wait before retrying. For a send, first confirm that no message arrived.
- **Offline checks** — From the repository root, run `node --test integrations/basecamp/share.test.mjs`. These tests use simulated responses and need no credentials.
