import { useFeatureSupport } from "@canva/app-hooks";
import {
  Alert,
  Button,
  HorizontalCard,
  ImageCard,
  LoadingIndicator,
  Rows,
  Select,
  Text,
  TextInput,
  Title,
} from "@canva/app-ui-kit";
import { addElementAtCursor, addElementAtPoint } from "@canva/design";
import { requestOpenExternalUrl } from "@canva/platform";
import type { AccessTokenResponse } from "@canva/user";
import { auth } from "@canva/user";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useIntl } from "react-intl";
import * as styles from "styles/components.css";
import type { Article, Site } from "../../api";
import { ApiError, listPublishedArticles, listSites } from "../../api";
import type { AddElement, StatLabels } from "../../insert";
import {
  addCover,
  addDescription,
  addStats,
  addTitle,
  statsLine,
} from "../../insert";

/** The Polar Rank server; BACKEND_HOST comes from CANVA_BACKEND_HOST at build time. */
export const API_BASE = BACKEND_HOST;
export const SIGNUP_URL = "https://polarrank.ai/?ref=canva";
/** Polar Rank access tokens carry the "mcp" scope (one grant for the API and the MCP server). */
const scope = new Set(["mcp"]);

type Part = "all" | "title" | "description" | "stats" | "cover";

export const App = () => {
  const intl = useIntl();
  const oauth = useMemo(() => auth.initOauth(), []);
  const isSupported = useFeatureSupport();
  const add: AddElement | undefined = [
    addElementAtPoint,
    addElementAtCursor,
  ].find((fn) => isSupported(fn));

  const [token, setToken] = useState<AccessTokenResponse | undefined>(
    undefined,
  );
  const [sites, setSites] = useState<Site[] | undefined>();
  const [siteId, setSiteId] = useState<string | undefined>();
  const [articles, setArticles] = useState<Article[] | undefined>();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Article | undefined>();
  const [busy, setBusy] = useState<Part | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [added, setAdded] = useState(false);

  const labels: StatLabels = useMemo(
    () => ({
      keyword: (keyword) =>
        intl.formatMessage(
          {
            defaultMessage: "Keyword: {keyword}",
            description:
              "Stat line part: the search keyword an article targets",
          },
          { keyword },
        ),
      searches: (n) =>
        intl.formatMessage(
          {
            defaultMessage: "{n, number} searches/mo",
            description:
              "Stat line part: monthly Google searches for the keyword",
          },
          { n },
        ),
      words: (n) =>
        intl.formatMessage(
          {
            defaultMessage: "{n, number} words",
            description: "Stat line part: the article's length in words",
          },
          { n },
        ),
      published: (date) =>
        intl.formatMessage(
          {
            defaultMessage: "Published {date, date, medium}",
            description: "Stat line part: the day the article went live",
          },
          { date },
        ),
    }),
    [intl],
  );

  const readToken = useCallback(
    async (forceRefresh = false) => {
      setToken(await oauth.getAccessToken({ forceRefresh, scope }));
    },
    [oauth],
  );

  useEffect(() => {
    readToken().catch((e) => setError(messageOf(e)));
  }, [readToken]);

  const connect = async () => {
    setError(undefined);
    try {
      const res = await oauth.requestAuthorization({ scope });
      if (res.status === "completed") await readToken();
    } catch (e) {
      setError(messageOf(e));
    }
  };

  const disconnect = async () => {
    await oauth.deauthorize();
    setToken(null);
    setSites(undefined);
    setSiteId(undefined);
    setArticles(undefined);
    setSelected(undefined);
  };

  /** A 401 means the connection was removed in Polar Rank: drop the token so the user can connect again. */
  const fail = useCallback(
    async (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) {
        await oauth.deauthorize();
        setToken(null);
      }
      setError(messageOf(e));
    },
    [oauth],
  );

  useEffect(() => {
    if (!token) return;
    listSites(API_BASE, token.token)
      .then((list) => {
        setSites(list);
        setSiteId(list[0]?.id);
      })
      .catch(fail);
  }, [token, fail]);

  useEffect(() => {
    if (!token || !siteId) return;
    setArticles(undefined);
    listPublishedArticles(API_BASE, token.token, siteId)
      .then(setArticles)
      .catch(fail);
  }, [token, siteId, fail]);

  const insert = async (article: Article, part: Part) => {
    if (!add) return;
    setBusy(part);
    setError(undefined);
    setAdded(false);
    try {
      if (part === "all" || part === "cover") await addCover(add, article);
      if (part === "all" || part === "title") await addTitle(add, article);
      if (part === "all" || part === "description")
        await addDescription(add, article);
      if (part === "all" || part === "stats")
        await addStats(add, statsLine(article, labels));
      setAdded(true);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(undefined);
    }
  };

  const errorAlert = error ? (
    <Alert tone="critical" onDismiss={() => setError(undefined)}>
      {error}
    </Alert>
  ) : null;

  if (token === undefined) return <LoadingIndicator size="medium" />;

  if (!token) {
    return (
      <div className={styles.scrollContainer}>
        <Rows spacing="2u">
          {errorAlert}
          <Title size="small">
            {intl.formatMessage({
              defaultMessage: "Your articles, ready to design",
              description: "Heading on the sign-in screen",
            })}
          </Title>
          <Text>
            {intl.formatMessage({
              defaultMessage:
                "Every article Polar Rank publishes for you comes with a title, a description, a cover and the numbers behind it. Connect your account to drop them into this design in one click.",
              description: "Sign-in screen body text",
            })}
          </Text>
          <Button variant="primary" onClick={connect} stretch>
            {intl.formatMessage({
              defaultMessage: "Connect Polar Rank",
              description: "Button that starts the Polar Rank sign-in",
            })}
          </Button>
          <Button
            variant="tertiary"
            onClick={() => requestOpenExternalUrl({ url: SIGNUP_URL })}
            stretch
          >
            {intl.formatMessage({
              defaultMessage: "No account yet? Get Polar Rank",
              description: "Link for people without a Polar Rank account",
            })}
          </Button>
        </Rows>
      </div>
    );
  }

  if (selected) {
    const stats = statsLine(selected, labels);
    return (
      <div className={styles.scrollContainer}>
        <Rows spacing="2u">
          <Button variant="tertiary" onClick={() => setSelected(undefined)}>
            {intl.formatMessage({
              defaultMessage: "Back to articles",
              description: "Returns from one article to the list",
            })}
          </Button>
          {errorAlert}
          {added ? (
            <Alert tone="positive" onDismiss={() => setAdded(false)}>
              {intl.formatMessage({
                defaultMessage: "Added to your design",
                description: "Confirmation after elements were inserted",
              })}
            </Alert>
          ) : null}
          {selected.coverImageUrl ? (
            <ImageCard
              thumbnailUrl={selected.coverImageUrl}
              alt={selected.title}
              ariaLabel={selected.title}
              onClick={() => insert(selected, "cover")}
            />
          ) : null}
          <Title size="small">{selected.title}</Title>
          {selected.metaDescription ? (
            <Text size="small">{selected.metaDescription}</Text>
          ) : null}
          <Text size="small" tone="tertiary">
            {stats}
          </Text>
          <Button
            variant="primary"
            stretch
            disabled={!add || Boolean(busy)}
            loading={busy === "all"}
            onClick={() => insert(selected, "all")}
          >
            {intl.formatMessage({
              defaultMessage: "Add everything to design",
              description:
                "Inserts the cover, title, description and stats of the article",
            })}
          </Button>
          <Button
            variant="secondary"
            stretch
            disabled={!add || Boolean(busy)}
            loading={busy === "title"}
            onClick={() => insert(selected, "title")}
          >
            {intl.formatMessage({
              defaultMessage: "Add title",
              description: "Inserts the article title as a heading",
            })}
          </Button>
          {selected.metaDescription ? (
            <Button
              variant="secondary"
              stretch
              disabled={!add || Boolean(busy)}
              loading={busy === "description"}
              onClick={() => insert(selected, "description")}
            >
              {intl.formatMessage({
                defaultMessage: "Add description",
                description: "Inserts the article's meta description",
              })}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            stretch
            disabled={!add || Boolean(busy)}
            loading={busy === "stats"}
            onClick={() => insert(selected, "stats")}
          >
            {intl.formatMessage({
              defaultMessage: "Add stats",
              description:
                "Inserts the keyword, searches, word count and publish date",
            })}
          </Button>
          {selected.coverImageUrl ? (
            <Button
              variant="secondary"
              stretch
              disabled={!add || Boolean(busy)}
              loading={busy === "cover"}
              onClick={() => insert(selected, "cover")}
            >
              {intl.formatMessage({
                defaultMessage: "Add cover image",
                description: "Uploads and inserts the article's cover image",
              })}
            </Button>
          ) : null}
        </Rows>
      </div>
    );
  }

  const q = query.trim().toLowerCase();
  const shown = (articles ?? []).filter(
    (a) =>
      !q ||
      a.title.toLowerCase().includes(q) ||
      a.keyword.toLowerCase().includes(q),
  );

  return (
    <div className={styles.scrollContainer}>
      <Rows spacing="2u">
        {errorAlert}
        {sites && sites.length > 1 ? (
          <Select
            stretch
            value={siteId}
            onChange={setSiteId}
            options={sites.map((s) => ({
              value: s.id,
              label: s.name || s.url,
            }))}
          />
        ) : null}
        <TextInput
          value={query}
          onChange={setQuery}
          placeholder={intl.formatMessage({
            defaultMessage: "Search your articles",
            description: "Placeholder of the article search box",
          })}
        />
        {articles === undefined && !error ? (
          <LoadingIndicator />
        ) : shown.length === 0 && articles ? (
          <Text>
            {articles.length === 0
              ? intl.formatMessage({
                  defaultMessage:
                    "No published articles yet. They show up here the moment Polar Rank publishes one.",
                  description:
                    "Empty state when the site has no published article",
                })
              : intl.formatMessage({
                  defaultMessage: "No article matches your search.",
                  description: "Empty state when the search finds nothing",
                })}
          </Text>
        ) : (
          shown.map((a) => (
            <HorizontalCard
              key={a.id}
              title={a.title}
              description={a.metaDescription ?? a.keyword}
              thumbnail={
                a.coverImageUrl
                  ? { url: a.coverImageUrl, alt: a.title }
                  : undefined
              }
              ariaLabel={a.title}
              onClick={() => {
                setAdded(false);
                setSelected(a);
              }}
            />
          ))
        )}
        <Button variant="tertiary" onClick={disconnect}>
          {intl.formatMessage({
            defaultMessage: "Disconnect Polar Rank",
            description: "Signs the user out of Polar Rank in this app",
          })}
        </Button>
      </Rows>
    </div>
  );
};

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
