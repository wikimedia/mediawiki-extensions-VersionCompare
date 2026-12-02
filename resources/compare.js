/**
 * Turning siteinfo API responses into a comparison table.
 *
 * The responses come from whatever wiki the user named, so nothing in them is
 * trusted. Values are type-checked and length-capped before use,
 * all text is inserted as text nodes, and only http(s) logo URLs are used.
 */

const MAX_FIELD_LENGTH = 500;
const MAX_NAME_LENGTH = 200;
const MAX_EXTENSIONS = 5000;

const WIKI_PROPERTIES = [
	'logo',
	'wikiid',
	'servername',
	'generator',
	'git-hash',
	'phpversion',
	'phpsapi',
	'dbtype',
	'dbversion'
];

const EXTENSION_PROPERTIES = [
	'version',
	'vcs-system',
	'vcs-version',
	'vcs-date'
];

/**
 * @param {*} value
 * @param {number} maxLength
 * @return {string|null} The value as a string, or null if it is not a string or number
 */
function toText( value, maxLength ) {
	if ( typeof value === 'number' && isFinite( value ) ) {
		value = String( value );
	}
	if ( typeof value !== 'string' ) {
		return null;
	}
	return value.length > maxLength ? value.slice( 0, maxLength ) : value;
}

function isPlainObject( value ) {
	return value !== null && typeof value === 'object' && !Array.isArray( value );
}

/**
 * Build the siteinfo query URL for a user-supplied API URL.
 *
 * Parameters already in the URL are kept, except the ones this query needs.
 *
 * @param {string} url Absolute http(s) URL of a wiki's api.php
 * @return {URL|null} The query URL, or null if url is not an absolute http(s) URL
 */
function buildApiUrl( url ) {
	let parsed;
	try {
		parsed = new URL( url );
	} catch ( e ) {
		return null;
	}
	if ( parsed.protocol !== 'http:' && parsed.protocol !== 'https:' ) {
		return null;
	}
	if ( parsed.username || parsed.password ) {
		return null;
	}
	parsed.searchParams.set( 'action', 'query' );
	parsed.searchParams.set( 'meta', 'siteinfo' );
	parsed.searchParams.set( 'siprop', 'general|extensions' );
	parsed.searchParams.set( 'format', 'json' );
	parsed.searchParams.delete( 'callback' );
	parsed.searchParams.delete( 'origin' );
	parsed.hash = '';
	return parsed;
}

/**
 * Extract and sanitize the version information from a siteinfo response.
 *
 * @param {*} json Parsed API response
 * @param {string} baseUrl URL the response came from, to resolve a relative logo URL
 * @return {Object|null} Version information, or null if the response is not siteinfo
 */
function toVersionInfo( json, baseUrl ) {
	if ( !isPlainObject( json ) || !isPlainObject( json.query ) ||
		!isPlainObject( json.query.general ) || !Array.isArray( json.query.extensions )
	) {
		return null;
	}
	const general = json.query.general;
	const info = {};
	WIKI_PROPERTIES.forEach( ( property ) => {
		info[ property ] = toText( general[ property ], MAX_FIELD_LENGTH ) || '';
	} );
	info.logo = toSafeImageUrl( info.logo, baseUrl );

	const extensions = new Map();
	json.query.extensions.slice( 0, MAX_EXTENSIONS ).forEach( ( extension ) => {
		if ( !isPlainObject( extension ) ) {
			return;
		}
		const name = toText( extension.name, MAX_NAME_LENGTH );
		if ( !name ) {
			return;
		}
		const e = {};
		EXTENSION_PROPERTIES.forEach( ( property ) => {
			const value = toText( extension[ property ], MAX_FIELD_LENGTH );
			if ( value !== null ) {
				e[ property ] = value;
			}
		} );
		extensions.set( name, e );
	} );
	info.extensions = extensions;
	info[ 'extension-count' ] = String( extensions.size );
	return info;
}

/**
 * @param {string} logo
 * @param {string} baseUrl
 * @return {string} An absolute http(s) URL, or '' if the logo is anything else
 */
function toSafeImageUrl( logo, baseUrl ) {
	if ( !logo ) {
		return '';
	}
	let parsed;
	try {
		parsed = new URL( logo, baseUrl );
	} catch ( e ) {
		return '';
	}
	return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
}

function element( tag, attributes, children ) {
	const el = document.createElement( tag );
	Object.keys( attributes || {} ).forEach( ( name ) => {
		el.setAttribute( name, attributes[ name ] );
	} );
	( children || [] ).forEach( ( child ) => {
		el.appendChild( typeof child === 'string' ? document.createTextNode( child ) : child );
	} );
	return el;
}

function paragraph( text ) {
	return element( 'p', {}, [ text ] );
}

function hasProperty( info, property ) {
	return info !== null && Object.prototype.hasOwnProperty.call( info, property );
}

function identicalProperties( info1, info2, properties ) {
	if ( info1 === null || info2 === null ) {
		return false;
	}
	return properties.every( ( property ) => {
		if ( !hasProperty( info1, property ) && !hasProperty( info2, property ) ) {
			return true;
		}
		return hasProperty( info1, property ) && hasProperty( info2, property ) &&
			info1[ property ] === info2[ property ];
	} );
}

/**
 * Extensions without a version, often ones installed from git, are told apart
 * by their commit.
 *
 * @param {Object} extension1
 * @param {Object} extension2
 * @return {boolean}
 */
function sameVersion( extension1, extension2 ) {
	if ( hasProperty( extension1, 'version' ) || hasProperty( extension2, 'version' ) ) {
		return extension1.version === extension2.version;
	}
	return extension1[ 'vcs-version' ] === extension2[ 'vcs-version' ];
}

function versionCell( info, properties, attributes ) {
	if ( info === null ) {
		return element( 'td', attributes, [ paragraph( '∅' ) ] );
	}
	const lines = properties
		.filter( ( property ) => hasProperty( info, property ) && info[ property ] !== '' )
		.map( ( property ) => paragraph( info[ property ] ) );
	if ( !lines.length ) {
		lines.push( paragraph( mw.msg( 'version-compare-no-version' ) ) );
	}
	return element( 'td', attributes, lines );
}

/**
 * @param {string} label
 * @param {Object|null} info1
 * @param {Object|null} info2
 * @param {string[]} properties
 * @param {boolean|null} match Whether the extension matches, or null for a non-extension row
 * @param {Object} options
 * @return {HTMLElement|null} The row, or null if the options hide it
 */
function formatRow( label, info1, info2, properties, match, options ) {
	if ( match !== null ) {
		if ( !match && options.hidediff ) {
			return null;
		}
		if ( match && options.hidematch ) {
			return null;
		}
	}

	let headerClass = null;
	if ( match === true ) {
		headerClass = 'version-compare-same';
	} else if ( match === false && info1 === null ) {
		headerClass = 'version-compare-wiki-2';
	} else if ( match === false && info2 === null ) {
		headerClass = 'version-compare-wiki-1';
	} else if ( match === false ) {
		headerClass = 'version-compare-different';
	}
	const headerAttributes = { scope: 'row' };
	if ( headerClass ) {
		headerAttributes.class = headerClass;
	}
	const header = element( 'th', headerAttributes, [ paragraph( label ) ] );

	if ( identicalProperties( info1, info2, properties ) ) {
		return element( 'tr', {}, [ header, versionCell( info1, properties, { colspan: '2' } ) ] );
	}
	return element( 'tr', {}, [
		header,
		versionCell( info1, properties, {} ),
		versionCell( info2, properties, {} )
	] );
}

function wikiHeader( info, className ) {
	const logo = info.logo ?
		element( 'img', { src: info.logo, alt: '', referrerpolicy: 'no-referrer' } ) :
		element( 'em', {}, [ mw.msg( 'version-compare-no-logo' ) ] );
	return element( 'th', { class: className + ' version-compare-wiki-header', scope: 'col' }, [
		logo,
		paragraph( info.wikiid ),
		paragraph( info.servername )
	] );
}

/**
 * @param {Object} info1 From toVersionInfo()
 * @param {Object} info2 From toVersionInfo()
 * @param {Object} options
 * @param {boolean} options.hidediff
 * @param {boolean} options.hidematch
 * @param {boolean} options.ignoreversion
 * @return {HTMLElement} The comparison table
 */
function renderComparison( info1, info2, options ) {
	const rows = [];
	rows.push( element( 'tr', {}, [
		element( 'td' ),
		wikiHeader( info1, 'version-compare-wiki-1' ),
		wikiHeader( info2, 'version-compare-wiki-2' )
	] ) );

	rows.push( formatRow( 'MediaWiki', info1, info2, [ 'generator', 'git-hash' ], null, options ) );
	rows.push( formatRow( 'PHP', info1, info2, [ 'phpversion', 'phpsapi' ], null, options ) );
	rows.push( formatRow( mw.msg( 'version-compare-database-label' ), info1, info2,
		[ 'dbtype', 'dbversion' ], null, options ) );

	const collator = new Intl.Collator( undefined, { sensitivity: 'base', numeric: true } );
	const names = Array.from(
		new Set( [ ...info1.extensions.keys(), ...info2.extensions.keys() ] )
	).sort( collator.compare );
	let unique1 = 0;
	let unique2 = 0;
	names.forEach( ( name ) => {
		const extension1 = info1.extensions.get( name ) || null;
		const extension2 = info2.extensions.get( name ) || null;
		if ( extension1 === null ) {
			unique2++;
		}
		if ( extension2 === null ) {
			unique1++;
		}
		const match = extension1 !== null && extension2 !== null &&
			( options.ignoreversion || sameVersion( extension1, extension2 ) );
		rows.push(
			formatRow( name, extension1, extension2, EXTENSION_PROPERTIES, match, options )
		);
	} );

	rows.push( formatRow( mw.msg( 'version-compare-extension-count-label' ), info1, info2,
		[ 'extension-count' ], null, options ) );
	rows.push( formatRow( mw.msg( 'version-compare-unique-extension-count-label' ),
		{ 'unique-extension-count': String( unique1 ) },
		{ 'unique-extension-count': String( unique2 ) },
		[ 'unique-extension-count' ], null, options ) );
	rows.push( element( 'tr', {}, [
		element( 'th', { scope: 'row' }, [
			paragraph( mw.msg( 'version-compare-same-extension-count-label' ) )
		] ),
		element( 'td', { colspan: '2' }, [ paragraph( String( info1.extensions.size - unique1 ) ) ] )
	] ) );

	return element( 'table', { class: 'version-compare-table' }, rows.filter( Boolean ) );
}

module.exports = {
	buildApiUrl,
	toVersionInfo,
	renderComparison
};
