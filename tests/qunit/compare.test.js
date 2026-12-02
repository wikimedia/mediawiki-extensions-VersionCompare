const compare = require( '../../resources/compare.js' );

function siteinfo( general, extensions ) {
	return { query: { general, extensions } };
}

const BASE = 'https://wiki.example.org/w/api.php?action=query';

QUnit.module( 'ext.VersionCompare.compare' );

QUnit.test( 'buildApiUrl', ( assert ) => {
	const url = compare.buildApiUrl( 'https://wiki.example.org/w/api.php?uselang=de&action=edit&origin=x&callback=f#frag' );
	assert.strictEqual( url.origin, 'https://wiki.example.org' );
	assert.strictEqual( url.searchParams.get( 'uselang' ), 'de', 'keeps other parameters' );
	assert.strictEqual( url.searchParams.get( 'action' ), 'query', 'overrides action' );
	assert.strictEqual( url.searchParams.get( 'meta' ), 'siteinfo' );
	assert.strictEqual( url.searchParams.get( 'format' ), 'json' );
	assert.false( url.searchParams.has( 'callback' ), 'drops JSONP callback' );
	assert.false( url.searchParams.has( 'origin' ), 'drops origin, which is set per request' );
	assert.strictEqual( url.hash, '' );

	[
		// eslint-disable-next-line no-script-url
		'javascript:alert(1)',
		'file:///etc/passwd',
		'ftp://wiki.example.org/',
		'//wiki.example.org/w/api.php',
		'wiki.example.org/w/api.php',
		'https://user:pass@wiki.example.org/w/api.php',
		''
	].forEach( ( bad ) => {
		assert.strictEqual( compare.buildApiUrl( bad ), null, bad );
	} );
} );

QUnit.test( 'toVersionInfo rejects responses that are not siteinfo', ( assert ) => {
	[
		null,
		'string',
		[],
		{},
		{ query: {} },
		{ query: { general: {} } },
		{ query: { general: {}, extensions: {} } },
		{ query: { general: [], extensions: [] } },
		{ error: { code: 'readapidenied' } }
	].forEach( ( json ) => {
		assert.strictEqual( compare.toVersionInfo( json, BASE ), null, JSON.stringify( json ) );
	} );
} );

QUnit.test( 'toVersionInfo sanitizes unexpected values', ( assert ) => {
	const info = compare.toVersionInfo( siteinfo( {
		wikiid: { toString: 'x' },
		servername: [ 'a', 'b' ],
		generator: 'MediaWiki 1.43.0',
		phpversion: 8.3,
		dbtype: 'x'.repeat( 10000 ),
		// eslint-disable-next-line no-script-url
		logo: 'javascript:alert(1)'
	}, [
		{ name: 'Good', version: '1.0', 'vcs-date': { evil: true } },
		{ name: { evil: true }, version: '1.0' },
		{ version: 'nameless' },
		'not an object',
		null,
		{ name: '__proto__', version: '6.6.6' },
		{ name: '<img src=x onerror=alert(1)>', version: '<b>2</b>' }
	] ), BASE );

	assert.strictEqual( info.wikiid, '', 'object becomes empty' );
	assert.strictEqual( info.servername, '', 'array becomes empty' );
	assert.strictEqual( info.generator, 'MediaWiki 1.43.0' );
	assert.strictEqual( info.phpversion, '8.3', 'number becomes string' );
	assert.strictEqual( info.dbtype.length, 500, 'long value is capped' );
	assert.strictEqual( info.logo, '', 'script URL logo is dropped' );

	assert.deepEqual( Array.from( info.extensions.keys() ),
		[ 'Good', '__proto__', '<img src=x onerror=alert(1)>' ] );
	assert.deepEqual( info.extensions.get( 'Good' ), { version: '1.0' }, 'object property dropped' );
	assert.strictEqual( info[ 'extension-count' ], '3' );
	assert.strictEqual( Object.prototype.version, undefined, 'no prototype pollution' );
} );

QUnit.test( 'toVersionInfo resolves the logo against the API URL', ( assert ) => {
	const logo = ( value ) => compare.toVersionInfo( siteinfo( { logo: value }, [] ), BASE ).logo;
	assert.strictEqual( logo( '/images/logo.png' ), 'https://wiki.example.org/images/logo.png' );
	assert.strictEqual( logo( '//cdn.example.org/logo.png' ), 'https://cdn.example.org/logo.png' );
	assert.strictEqual( logo( 'data:image/svg+xml,<svg/>' ), '' );
	assert.strictEqual( logo( '' ), '' );
} );

QUnit.test( 'toVersionInfo caps the number of extensions', ( assert ) => {
	const extensions = [];
	for ( let i = 0; i < 6000; i++ ) {
		extensions.push( { name: 'E' + i } );
	}
	const info = compare.toVersionInfo( siteinfo( {}, extensions ), BASE );
	assert.strictEqual( info.extensions.size, 5000 );
} );

function rowTexts( table ) {
	return Array.from( table.rows ).map(
		( row ) => Array.from( row.cells ).map( ( cell ) => cell.textContent )
	);
}

QUnit.test( 'renderComparison', ( assert ) => {
	const info1 = compare.toVersionInfo( siteinfo(
		{ wikiid: 'one', servername: 'one.example', generator: 'MediaWiki 1.43.0', phpversion: '8.3', dbtype: 'mysql' },
		[
			{ name: 'Same', version: '1.0' },
			{ name: 'Changed', version: '1.0' },
			{ name: 'OnlyOne', version: '3.0' },
			{ name: '<b>Bold</b>', version: '<i>1</i>' }
		]
	), BASE );
	const info2 = compare.toVersionInfo( siteinfo(
		{ wikiid: 'two', servername: 'two.example', generator: 'MediaWiki 1.43.0', phpversion: '8.4', dbtype: 'mysql' },
		[
			{ name: 'Same', version: '1.0' },
			{ name: 'Changed', version: '2.0' },
			{ name: 'OnlyTwo' }
		]
	), BASE );

	const table = compare.renderComparison( info1, info2, {} );
	const rows = rowTexts( table );
	assert.deepEqual( rows[ 1 ], [ 'MediaWiki', 'MediaWiki 1.43.0' ], 'identical row spans both columns' );
	assert.deepEqual( rows[ 2 ], [ 'PHP', '8.3', '8.4' ] );
	assert.deepEqual( rows.map( ( r ) => r[ 0 ] ).slice( 4, 9 ),
		[ '<b>Bold</b>', 'Changed', 'OnlyOne', 'OnlyTwo', 'Same' ], 'extensions sorted' );
	assert.deepEqual( rows[ 7 ], [ 'OnlyTwo', '\u2205', mw.msg( 'version-compare-no-version' ) ] );
	assert.deepEqual( rows[ rows.length - 2 ].slice( 1 ), [ '2', '1' ], 'unique counts' );
	assert.deepEqual( rows[ rows.length - 1 ].slice( 1 ), [ '2' ], 'shared count' );

	assert.strictEqual( table.querySelector( 'b' ), null, 'names are text, not markup' );
	assert.strictEqual( table.querySelector( 'i' ), null, 'versions are text, not markup' );
	assert.strictEqual( table.querySelector( 'img' ), null, 'no logo, no image' );

	const headers = Array.from( table.rows ).slice( 4, 9 )
		.map( ( row ) => row.cells[ 0 ].className );
	assert.deepEqual( headers, [
		'version-compare-wiki-1',
		'version-compare-different',
		'version-compare-wiki-1',
		'version-compare-wiki-2',
		'version-compare-same'
	] );
} );

QUnit.test( 'renderComparison options', ( assert ) => {
	const info1 = compare.toVersionInfo( siteinfo( {}, [
		{ name: 'Same', version: '1.0' }, { name: 'Changed', version: '1.0' }
	] ), BASE );
	const info2 = compare.toVersionInfo( siteinfo( {}, [
		{ name: 'Same', version: '1.0' }, { name: 'Changed', version: '2.0' }
	] ), BASE );
	const names = ( options ) => rowTexts( compare.renderComparison( info1, info2, options ) )
		.map( ( r ) => r[ 0 ] )
		.filter( ( name ) => name === 'Same' || name === 'Changed' );

	assert.deepEqual( names( { hidediff: true } ), [ 'Same' ] );
	assert.deepEqual( names( { hidematch: true } ), [ 'Changed' ] );
	assert.deepEqual( names( { hidematch: true, ignoreversion: true } ), [] );
} );

QUnit.test( 'renderComparison compares the commit of extensions without a version', ( assert ) => {
	const info1 = compare.toVersionInfo( siteinfo( {}, [
		{ name: 'Same', 'vcs-version': 'abc' },
		{ name: 'Changed', 'vcs-version': 'abc' },
		{ name: 'Versioned', version: '1.0', 'vcs-version': 'abc' },
		{ name: 'OneVersioned', version: '1.0' }
	] ), BASE );
	const info2 = compare.toVersionInfo( siteinfo( {}, [
		{ name: 'Same', 'vcs-version': 'abc' },
		{ name: 'Changed', 'vcs-version': 'def' },
		{ name: 'Versioned', version: '1.0', 'vcs-version': 'def' },
		{ name: 'OneVersioned', 'vcs-version': 'abc' }
	] ), BASE );
	const names = rowTexts( compare.renderComparison( info1, info2, { hidediff: true } ) )
		.map( ( r ) => r[ 0 ] );

	assert.true( names.includes( 'Same' ) );
	assert.true( names.includes( 'Versioned' ), 'the version decides when there is one' );
	assert.false( names.includes( 'Changed' ) );
	assert.false( names.includes( 'OneVersioned' ) );
} );

QUnit.test( 'renderComparison marks the headers of columns and rows', ( assert ) => {
	const info = compare.toVersionInfo( siteinfo( {}, [ { name: 'Cite' } ] ), BASE );
	const table = compare.renderComparison( info, info, {} );
	const [ corner, ...wikis ] = Array.from( table.rows[ 0 ].cells );

	assert.strictEqual( corner.tagName, 'TD' );
	assert.deepEqual( wikis.map( ( cell ) => cell.getAttribute( 'scope' ) ), [ 'col', 'col' ] );
	Array.from( table.rows ).slice( 1 ).forEach( ( row ) => {
		assert.strictEqual( row.cells[ 0 ].getAttribute( 'scope' ), 'row', row.cells[ 0 ].textContent );
	} );
} );

QUnit.test( 'renderComparison sorts extensions regardless of case', ( assert ) => {
	const info = compare.toVersionInfo( siteinfo( {}, [
		{ name: 'intersection' }, { name: 'Babel' }, { name: 'Cite' }
	] ), BASE );
	const names = rowTexts( compare.renderComparison( info, info, {} ) )
		.map( ( r ) => r[ 0 ] )
		.filter( ( name ) => [ 'intersection', 'Babel', 'Cite' ].includes( name ) );

	assert.deepEqual( names, [ 'Babel', 'Cite', 'intersection' ] );
} );

QUnit.test( 'renderComparison shows only http(s) logos', ( assert ) => {
	const info = compare.toVersionInfo( siteinfo( { logo: '/logo.png' }, [] ), BASE );
	const img = compare.renderComparison( info, info, {} ).querySelector( 'img' );
	assert.strictEqual( img.getAttribute( 'src' ), 'https://wiki.example.org/logo.png' );
	assert.strictEqual( img.getAttribute( 'referrerpolicy' ), 'no-referrer' );
} );
