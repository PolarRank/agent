import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeProperties,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';
import { getSites, polarRankApiRequest } from './shared/transport';

// Programmatic style: every response is wrapped in { ok, data: { sites | articles | facts } }, list operations
// must be split into one item per record with Return All / Limit applied client-side, and Keyword > Add turns a
// comma-separated field into an array. Doing this per operation in execute() is clearer than routing hooks.

const show = (resource: string, operation: string[]) => ({
	show: { resource: [resource], operation },
});

const siteIdField = (resource: string, operation: string[]): INodeProperties => ({
	displayName: 'Site Name or ID',
	name: 'siteId',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getSites' },
	required: true,
	default: '',
	description:
		'The website in your Polar Rank workspace. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	displayOptions: show(resource, operation),
});

const articleIdField = (operation: string[]): INodeProperties => ({
	displayName: 'Article ID',
	name: 'articleId',
	type: 'string',
	required: true,
	default: '',
	description: 'The ID of the article',
	displayOptions: show('article', operation),
});

const limitFields = (resource: string): INodeProperties[] => [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: show(resource, ['getAll']),
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { resource: [resource], operation: ['getAll'], returnAll: [false] } },
	},
];

export class PolarRank implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Polar Rank',
		name: 'polarRank',
		icon: { light: 'file:../../icons/polarrank.svg', dark: 'file:../../icons/polarrank.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			"Have Polar Rank's agents write, fact-check and publish articles that get a business named in Google and ChatGPT",
		defaults: { name: 'Polar Rank' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'polarRankApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Article', value: 'article' },
					{ name: 'Keyword', value: 'keyword' },
					{ name: 'Knowledge', value: 'knowledge' },
					{ name: 'Site', value: 'site' },
				],
				default: 'article',
			},

			// Site
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['site'] } },
				options: [
					{
						name: 'Get',
						value: 'get',
						description: 'Get a site and its analysis',
						action: 'Get a site',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List the sites in your workspace',
						action: 'Get many sites',
					},
				],
				default: 'getAll',
			},
			siteIdField('site', ['get']),
			...limitFields('site'),

			// Article
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['article'] } },
				options: [
					{
						name: 'Approve',
						value: 'approve',
						description: 'Approve an article so it publishes on its scheduled day',
						action: 'Approve an article',
					},
					{
						name: 'Generate',
						value: 'generate',
						description:
							"Have Polar Rank's agents research, write and fact-check an article for a keyword",
						action: 'Generate an article',
					},
					{
						name: 'Get',
						value: 'get',
						description: 'Get an article and where it was published',
						action: 'Get an article',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: "List a site's articles, newest first",
						action: 'Get many articles',
					},
					{
						name: 'Import',
						value: 'import',
						description: 'Import an article you wrote in Markdown',
						action: 'Import an article',
					},
					{
						name: 'Publish',
						value: 'publish',
						description: 'Publish an article now to every connected integration',
						action: 'Publish an article',
					},
				],
				default: 'generate',
			},
			siteIdField('article', ['generate', 'getAll', 'import']),
			articleIdField(['get', 'approve', 'publish']),
			{
				displayName: 'Keyword',
				name: 'keyword',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'best crm for small agencies',
				description:
					'Keyword or buyer question to write about. Writing takes a few minutes and uses one article from the monthly quota; poll Get until the status is review.',
				displayOptions: show('article', ['generate']),
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: show('article', ['get']),
				options: [
					{
						displayName: 'Include Content',
						name: 'includeContent',
						type: 'boolean',
						default: false,
						description: 'Whether to return the article body as Markdown and HTML',
					},
				],
			},
			...limitFields('article'),
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: show('article', ['getAll']),
				options: [
					{
						displayName: 'Status',
						name: 'status',
						type: 'string',
						default: '',
						placeholder: 'published',
						description: 'Only articles with this status, e.g. review, approved, published',
					},
				],
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				required: true,
				default: '',
				displayOptions: show('article', ['import']),
			},
			{
				displayName: 'Content (Markdown)',
				name: 'contentMarkdown',
				type: 'string',
				typeOptions: { rows: 8 },
				required: true,
				default: '',
				displayOptions: show('article', ['import']),
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: show('article', ['import']),
				options: [
					{
						displayName: 'Meta Description',
						name: 'meta_description',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Publish Now',
						name: 'publish',
						type: 'boolean',
						default: false,
						description: 'Whether to publish at once instead of landing in review',
					},
					{ displayName: 'Slug', name: 'slug', type: 'string', default: '' },
					{
						displayName: 'Tags',
						name: 'tags',
						type: 'string',
						default: '',
						description: 'Comma-separated tags',
					},
				],
			},

			// Keyword
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['keyword'] } },
				options: [
					{
						name: 'Add',
						value: 'add',
						description: "Add keywords to a site's plan",
						action: 'Add keywords',
					},
				],
				default: 'add',
			},
			siteIdField('keyword', ['add']),
			{
				displayName: 'Keywords',
				name: 'keywords',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'ai seo agency, how to rank in chatgpt',
				description: 'Comma-separated keywords (up to 200)',
				displayOptions: show('keyword', ['add']),
			},

			// Knowledge
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['knowledge'] } },
				options: [
					{
						name: 'Add',
						value: 'add',
						description:
							'Save a link or text; Polar Rank extracts facts its writer uses and never contradicts',
						action: 'Add knowledge',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: "List a site's knowledge facts",
						action: 'Get many knowledge facts',
					},
				],
				default: 'add',
			},
			siteIdField('knowledge', ['add', 'getAll']),
			{
				displayName: 'Source',
				name: 'source',
				type: 'options',
				required: true,
				options: [
					{ name: 'URL', value: 'url', description: 'A page, PDF, YouTube video or podcast' },
					{ name: 'Text', value: 'text', description: 'Pasted text' },
				],
				default: 'url',
				displayOptions: show('knowledge', ['add']),
			},
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://example.com/about',
				displayOptions: { show: { resource: ['knowledge'], operation: ['add'], source: ['url'] } },
			},
			{
				displayName: 'Text',
				name: 'text',
				type: 'string',
				typeOptions: { rows: 6 },
				required: true,
				default: '',
				description: 'Up to 60,000 characters',
				displayOptions: { show: { resource: ['knowledge'], operation: ['add'], source: ['text'] } },
			},
			{
				displayName: 'Additional Fields',
				name: 'knowledgeFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: show('knowledge', ['add']),
				options: [
					{
						displayName: 'Title',
						name: 'title',
						type: 'string',
						default: '',
						description: 'A title for this knowledge',
					},
				],
			},
			...limitFields('knowledge'),
		],
	};

	methods = {
		loadOptions: { getSites },
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const enc = encodeURIComponent;

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				let result: IDataObject | IDataObject[];

				const list = (rows: unknown) => {
					const all = (rows as IDataObject[] | undefined) ?? [];
					if (this.getNodeParameter('returnAll', i) as boolean) return all;
					return all.slice(0, this.getNodeParameter('limit', i) as number);
				};
				const siteId = () => enc(this.getNodeParameter('siteId', i) as string);
				const articleId = () => enc(this.getNodeParameter('articleId', i) as string);

				if (resource === 'site' && operation === 'getAll') {
					result = list((await polarRankApiRequest.call(this, 'GET', '/sites')).sites);
				} else if (resource === 'site' && operation === 'get') {
					result = (await polarRankApiRequest.call(this, 'GET', `/sites/${siteId()}`))
						.site as IDataObject;
				} else if (resource === 'article' && operation === 'generate') {
					const keyword = this.getNodeParameter('keyword', i) as string;
					result = await polarRankApiRequest.call(
						this,
						'POST',
						`/sites/${siteId()}/articles/generate`,
						{ keyword },
					);
				} else if (resource === 'article' && operation === 'getAll') {
					const filters = this.getNodeParameter('filters', i) as IDataObject;
					const qs: IDataObject = filters.status ? { status: filters.status } : {};
					result = list(
						(
							await polarRankApiRequest.call(
								this,
								'GET',
								`/sites/${siteId()}/articles`,
								undefined,
								qs,
							)
						).articles,
					);
				} else if (resource === 'article' && operation === 'get') {
					const options = this.getNodeParameter('options', i) as IDataObject;
					const qs: IDataObject = options.includeContent ? { include_content: 'true' } : {};
					const data = await polarRankApiRequest.call(
						this,
						'GET',
						`/articles/${articleId()}`,
						undefined,
						qs,
					);
					result = { ...(data.article as IDataObject), publications: data.publications };
				} else if (resource === 'article' && operation === 'approve') {
					result = {
						id: this.getNodeParameter('articleId', i),
						...(await polarRankApiRequest.call(this, 'POST', `/articles/${articleId()}/approve`)),
					};
				} else if (resource === 'article' && operation === 'publish') {
					result = {
						id: this.getNodeParameter('articleId', i),
						...(await polarRankApiRequest.call(this, 'POST', `/articles/${articleId()}/publish`)),
					};
				} else if (resource === 'article' && operation === 'import') {
					const extra = this.getNodeParameter('additionalFields', i) as IDataObject;
					const body: IDataObject = {
						title: this.getNodeParameter('title', i),
						content_markdown: this.getNodeParameter('contentMarkdown', i),
					};
					if (extra.meta_description) body.meta_description = extra.meta_description;
					if (extra.slug) body.slug = extra.slug;
					if (extra.publish !== undefined) body.publish = extra.publish;
					if (extra.tags)
						body.tags = String(extra.tags)
							.split(',')
							.map((t) => t.trim())
							.filter(Boolean);
					result = (
						await polarRankApiRequest.call(this, 'POST', `/sites/${siteId()}/articles`, body)
					).article as IDataObject;
				} else if (resource === 'keyword' && operation === 'add') {
					const keywords = (this.getNodeParameter('keywords', i) as string)
						.split(',')
						.map((k) => k.trim())
						.filter(Boolean);
					if (!keywords.length)
						throw new NodeOperationError(this.getNode(), 'Give at least one keyword', {
							itemIndex: i,
						});
					result = await polarRankApiRequest.call(this, 'POST', `/sites/${siteId()}/keywords`, {
						keywords,
					});
				} else if (resource === 'knowledge' && operation === 'add') {
					const source = this.getNodeParameter('source', i) as string;
					const body: IDataObject = { [source]: this.getNodeParameter(source, i) };
					const fields = this.getNodeParameter('knowledgeFields', i) as IDataObject;
					if (fields.title) body.title = fields.title;
					result = await polarRankApiRequest.call(
						this,
						'POST',
						`/sites/${siteId()}/knowledge`,
						body,
					);
				} else if (resource === 'knowledge' && operation === 'getAll') {
					result = list(
						(await polarRankApiRequest.call(this, 'GET', `/sites/${siteId()}/knowledge`)).facts,
					);
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`Unsupported operation ${resource}:${operation}`,
						{ itemIndex: i },
					);
				}

				for (const json of Array.isArray(result) ? result : [result]) {
					returnData.push({ json, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
