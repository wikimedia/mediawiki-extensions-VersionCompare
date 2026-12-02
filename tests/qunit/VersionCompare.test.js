const versionCompare = require( '../../resources/VersionCompare.js' );

const SITEINFO = {
	query: {
		general: { wikiid: 'otherwiki', generator: 'MediaWiki 1.43.0' },
		extensions: [ { name: 'Cite', version: '1.0.0' } ]
	}
};
const READ_DENIED = { error: { code: 'readapidenied' } };
const OTHER_API = 'https://other.example.org/w/api.php';

function respond( json ) {
	return Promise.resolve( { ok: true, status: 200, json: () => Promise.resolve( json ) } );
}

function networkError() {
	const promise = Promise.reject( new TypeError( 'Failed to fetch' ) );
	// Not an unhandled rejection while it waits for the code under test.
	promise.catch( () => {} );
	return promise;
}

function call( fetch, n ) {
	const [ url, init ] = fetch.getCall( n ).args;
	return { params: new URL( url ).searchParams, credentials: init.credentials };
}

async function waitFor( check ) {
	while ( !check() ) {
		await new Promise( ( resolve ) => {
			setTimeout( resolve );
		} );
	}
	return check();
}

function newStatus() {
	const status = document.createElement( 'div' );
	document.getElementById( 'qunit-fixture' ).appendChild( status );
	return status;
}

QUnit.module( 'ext.VersionCompare', QUnit.newMwEnvironment( {
	beforeEach() {
		this.fetch = this.sandbox.stub( window, 'fetch' );
	}
} ) );

QUnit.test( 'fetchSiteinfo reads another wiki anonymously', async function ( assert ) {
	this.fetch.returns( respond( SITEINFO ) );

	const json = await versionCompare.fetchSiteinfo( new URL( OTHER_API ) );

	assert.deepEqual( json, SITEINFO );
	assert.strictEqual( this.fetch.callCount, 1 );
	assert.strictEqual( call( this.fetch, 0 ).params.get( 'origin' ), '*' );
	assert.strictEqual( call( this.fetch, 0 ).credentials, 'omit' );
} );

QUnit.test( 'fetchSiteinfo retries a private wiki with the viewer\'s session', async function ( assert ) {
	this.fetch.onFirstCall().returns( respond( READ_DENIED ) );
	this.fetch.onSecondCall().returns( respond( SITEINFO ) );

	const json = await versionCompare.fetchSiteinfo( new URL( OTHER_API ) );

	assert.deepEqual( json, SITEINFO );
	assert.strictEqual( call( this.fetch, 1 ).params.get( 'origin' ), location.origin );
	assert.strictEqual( call( this.fetch, 1 ).credentials, 'include' );
} );

QUnit.test( 'fetchSiteinfo returns the denial when the retry fails', async function ( assert ) {
	this.fetch.onFirstCall().returns( respond( READ_DENIED ) );
	this.fetch.onSecondCall().returns( networkError() );

	const json = await versionCompare.fetchSiteinfo( new URL( OTHER_API ) );

	assert.deepEqual( json, READ_DENIED );
} );

QUnit.test( 'fetchSiteinfo reads this wiki with the viewer\'s session', async function ( assert ) {
	this.fetch.returns( respond( SITEINFO ) );

	await versionCompare.fetchSiteinfo( new URL( '/w/api.php', location.origin ) );

	assert.strictEqual( call( this.fetch, 0 ).params.has( 'origin' ), false );
	assert.strictEqual( call( this.fetch, 0 ).credentials, 'same-origin' );
} );

QUnit.test( 'getVersionInfo returns the version information', async function ( assert ) {
	this.fetch.returns( respond( SITEINFO ) );
	const status = newStatus();

	const info = await versionCompare.getVersionInfo( OTHER_API, status );

	assert.strictEqual( info.wikiid, 'otherwiki' );
	assert.strictEqual( status.textContent, '' );
} );

QUnit.test( 'getVersionInfo rejects a URL that is not http or https', async function ( assert ) {
	const status = newStatus();

	const info = await versionCompare.getVersionInfo( 'ftp://other.example.org/api.php', status );

	assert.strictEqual( info, null );
	assert.strictEqual( this.fetch.callCount, 0 );
	assert.strictEqual(
		status.textContent,
		mw.msg( 'version-compare-url-invalid', 'ftp://other.example.org/api.php' )
	);
} );

QUnit.test( 'getVersionInfo accepts a pasted response when the wiki cannot be read', async function ( assert ) {
	this.fetch.returns( networkError() );
	const status = newStatus();

	const promise = versionCompare.getVersionInfo( OTHER_API, status );
	const textarea = await waitFor( () => status.querySelector( 'textarea' ) );
	const button = status.querySelector( '.oo-ui-buttonElement-button' );
	const invalid = status.querySelector( '.version-compare-paste .error' );
	assert.true( status.textContent.includes( mw.msg( 'version-compare-url-error', OTHER_API ) ) );
	assert.true( invalid.hidden );

	textarea.value = '{"not": "siteinfo"}';
	button.click();
	assert.false( invalid.hidden );

	textarea.value = JSON.stringify( SITEINFO );
	button.click();
	const info = await promise;

	assert.strictEqual( info.wikiid, 'otherwiki' );
	assert.strictEqual( status.textContent, '' );
} );

QUnit.test( 'saveOptions updates the form and the address', function ( assert ) {
	const replaceState = this.sandbox.stub( history, 'replaceState' );
	const form = document.createElement( 'form' );
	form.className = 'mw-htmlform';
	[ 'hidediff', 'hidematch', 'ignoreversion' ].forEach( ( name ) => {
		const input = document.createElement( 'input' );
		input.type = 'hidden';
		input.name = name;
		input.value = name === 'hidematch' ? '1' : '0';
		form.appendChild( input );
	} );
	document.getElementById( 'qunit-fixture' ).appendChild( form );

	versionCompare.saveOptions( { hidediff: true, hidematch: false, ignoreversion: false } );

	assert.deepEqual(
		Array.from( form.elements ).map( ( input ) => input.value ),
		[ '1', '0', '0' ]
	);
	const params = new URL( replaceState.getCall( 0 ).args[ 2 ] ).searchParams;
	assert.strictEqual( params.get( 'hidediff' ), '1' );
	assert.false( params.has( 'hidematch' ) );
	assert.false( params.has( 'ignoreversion' ) );
} );
