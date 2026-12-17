import {
	NodeApiError,
	NodeConnectionTypes,
	type IDataObject,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type IPollFunctions,
	type JsonObject,
} from 'n8n-workflow';
import { getSites, polarRankApiRequest } from '../PolarRank/shared/transport';

export class PolarRankTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Polar Rank Trigger',
		name: 'polarRankTrigger',
		icon: { light: 'file:../../icons/polarrank.svg', dark: 'file:../../icons/polarrank.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: 'New published article',
		description: 'Starts the workflow when Polar Rank publishes a new article for a site',
		defaults: { name: 'Polar Rank Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'polarRankApi', required: true }],
		properties: [
			{
				displayName: 'Site Name or ID',
				name: 'siteId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getSites' },
				required: true,
				default: '',
				description:
					'The website to watch. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
		],
	};

	methods = {
		loadOptions: { getSites },
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const siteId = this.getNodeParameter('siteId') as string;
		const state = this.getWorkflowStaticData('node') as {
			lastPublishedAt?: string;
			seenIds?: string[];
		};

		let articles: IDataObject[];
		try {
			const data = await polarRankApiRequest.call(
				this,
				'GET',
				`/sites/${encodeURIComponent(siteId)}/articles`,
				undefined,
				{ status: 'published' },
			);
			articles = ((data.articles as IDataObject[] | undefined) ?? []).filter((a) => a.published_at);
		} catch (error) {
			throw new NodeApiError(this.getNode(), error as JsonObject);
		}
		articles.sort((a, b) => String(b.published_at).localeCompare(String(a.published_at)));

		// Manual test run: show the latest published article so the user can map its fields.
		if (this.getMode() === 'manual') {
			return articles.length ? [[{ json: articles[0] }]] : null;
		}

		// First activation: remember what is already published and emit nothing.
		if (state.lastPublishedAt === undefined) {
			state.lastPublishedAt = String(articles[0]?.published_at ?? new Date(0).toISOString());
			state.seenIds = articles
				.filter((a) => a.published_at === state.lastPublishedAt)
				.map((a) => String(a.id));
			return null;
		}

		const last = state.lastPublishedAt;
		const seen = new Set(state.seenIds ?? []);
		const fresh = articles.filter((a) => {
			const at = String(a.published_at);
			return at > last || (at === last && !seen.has(String(a.id)));
		});
		if (!fresh.length) return null;

		state.lastPublishedAt = String(fresh[0].published_at);
		state.seenIds = articles
			.filter((a) => a.published_at === state.lastPublishedAt)
			.map((a) => String(a.id));
		return [fresh.reverse().map((json) => ({ json }))];
	}
}
