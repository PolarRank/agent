import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IPollFunctions,
} from 'n8n-workflow';

export const BASE_URL = 'https://polarrank.ai/api/v1';

/**
 * Calls the Polar Rank REST API and returns the `data` object of its `{ ok, data }` envelope.
 * Non-2xx responses (`{ ok: false, error }`) are thrown by the n8n HTTP helper, so callers wrap them in NodeApiError.
 */
export async function polarRankApiRequest(
	this: IExecuteFunctions | ILoadOptionsFunctions | IPollFunctions,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs: IDataObject = {},
): Promise<IDataObject> {
	const options: IHttpRequestOptions = {
		method,
		url: `${BASE_URL}${path}`,
		qs,
		json: true,
	};
	if (body !== undefined) options.body = body;
	const response = (await this.helpers.httpRequestWithAuthentication.call(
		this,
		'polarRankApi',
		options,
	)) as { ok: boolean; data?: IDataObject; error?: string };
	return response.data ?? {};
}

export async function getSites(this: ILoadOptionsFunctions) {
	const data = await polarRankApiRequest.call(this, 'GET', '/sites');
	const sites = (data.sites as IDataObject[] | undefined) ?? [];
	return sites.map((site) => ({
		name: `${site.name as string} (${site.url as string})`,
		value: site.id as string,
	}));
}
