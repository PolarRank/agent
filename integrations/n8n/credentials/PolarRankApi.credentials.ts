import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class PolarRankApi implements ICredentialType {
	name = 'polarRankApi';

	displayName = 'Polar Rank API';

	icon: Icon = { light: 'file:../icons/polarrank.svg', dark: 'file:../icons/polarrank.dark.svg' };

	documentationUrl = 'https://polarrank.ai/mcp';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			placeholder: 'rp_live_...',
			description: 'Create a key at https://polarrank.ai/app/settings',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://polarrank.ai/api/v1',
			url: '/whoami',
			method: 'GET',
		},
	};
}
