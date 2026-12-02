/**
 * Fetch the two wikis' siteinfo in the browser and show the comparison.
 *
 * The requests are made by the viewer's browser, so any wiki the viewer can
 * reach can be compared. Other wikis are read with anonymous CORS
 * (origin=*). A private wiki that lists this wiki in $wgCrossSiteAJAXdomains is
 * read with the viewer's own session; any other wiki can be compared by pasting
 * its API response.
 */
const compare = require( './compare.js' );
const filters = require( './filters.js' );

/**
 * @param {URL} apiUrl
 * @param {Object} params Extra query parameters
 * @param {string} credentials Value for fetch()'s credentials option
 * @return {Promise<Object>} Parsed JSON response
 */
function getJson( apiUrl, params, credentials ) {
	const url = new URL( apiUrl.href );
	Object.keys( params ).forEach( ( name ) => url.searchParams.set( name, params[ name ] ) );
	return fetch( url.href, { credentials, headers: { Accept: 'application/json' } } )
		.then( ( response ) => {
			if ( !response.ok ) {
				throw new Error( 'HTTP ' + response.status );
			}
			return response.json();
		} );
}

function isReadDenied( json ) {
	return json && json.error && json.error.code === 'readapidenied';
}

/**
 * @param {URL} apiUrl
 * @return {Promise<Object>} Parsed siteinfo response
 */
function fetchSiteinfo( apiUrl ) {
	if ( apiUrl.origin === location.origin ) {
		return getJson( apiUrl, {}, 'same-origin' );
	}
	return getJson( apiUrl, { origin: '*' }, 'omit' ).then( ( json ) => {
		if ( !isReadDenied( json ) ) {
			return json;
		}
		// Works only if that wiki lists this one in $wgCrossSiteAJAXdomains.
		return getJson( apiUrl, { origin: location.origin }, 'include' )
			.catch( () => json );
	} );
}

function errorMessage( text ) {
	const p = document.createElement( 'p' );
	p.className = 'error';
	p.textContent = text;
	return p;
}

/**
 * Ask the viewer to paste the API response for a wiki that could not be read.
 *
 * @param {HTMLElement} status Element to show the form in
 * @param {string} displayUrl
 * @param {URL} apiUrl
 * @return {Promise<Object>} Version information from the pasted response
 */
function askForPaste( status, displayUrl, apiUrl ) {
	return new Promise( ( resolve ) => {
		const help = document.createElement( 'p' );
		help.textContent = mw.msg( 'version-compare-paste-help' ) + ' ';
		const link = document.createElement( 'a' );
		link.href = apiUrl.href;
		link.target = '_blank';
		link.rel = 'noopener noreferrer';
		link.textContent = mw.msg( 'version-compare-paste-link' );
		help.appendChild( link );

		const textarea = new OO.ui.MultilineTextInputWidget( { rows: 6 } );
		textarea.$input.attr( 'aria-label', mw.msg( 'version-compare-paste-label', displayUrl ) );

		const invalid = errorMessage( mw.msg( 'version-compare-paste-invalid' ) );
		invalid.hidden = true;

		const button = new OO.ui.ButtonWidget( {
			label: mw.msg( 'version-compare-paste-button' ),
			flags: [ 'primary', 'progressive' ]
		} );
		button.on( 'click', () => {
			let info = null;
			try {
				info = compare.toVersionInfo( JSON.parse( textarea.getValue() ), apiUrl.href );
			} catch ( e ) {}
			if ( info === null ) {
				invalid.hidden = false;
				return;
			}
			status.textContent = '';
			resolve( info );
		} );

		const form = document.createElement( 'div' );
		form.className = 'version-compare-paste';
		form.append( help, textarea.$element[ 0 ], invalid, button.$element[ 0 ] );
		status.appendChild( form );
	} );
}

/**
 * @param {string} url User-supplied API URL, or '' for this wiki
 * @param {HTMLElement} status Element for errors and the paste form
 * @return {Promise<Object|null>} Version information, or null if the URL is invalid
 */
function getVersionInfo( url, status ) {
	const displayUrl = url || mw.util.wikiScript( 'api' );
	const apiUrl = compare.buildApiUrl(
		url || new URL( mw.util.wikiScript( 'api' ), location.href ).href
	);
	if ( apiUrl === null ) {
		status.appendChild( errorMessage( mw.msg( 'version-compare-url-invalid', displayUrl ) ) );
		return Promise.resolve( null );
	}
	status.textContent = mw.msg( 'version-compare-loading' );
	return fetchSiteinfo( apiUrl ).then(
		( json ) => {
			status.textContent = '';
			const info = compare.toVersionInfo( json, apiUrl.href );
			if ( info !== null ) {
				return info;
			}
			status.appendChild( errorMessage( mw.msg(
				isReadDenied( json ) ? 'version-compare-private-error' : 'version-compare-url-error',
				displayUrl
			) ) );
			return askForPaste( status, displayUrl, apiUrl );
		},
		() => {
			status.textContent = '';
			status.appendChild( errorMessage( mw.msg( 'version-compare-url-error', displayUrl ) ) );
			return askForPaste( status, displayUrl, apiUrl );
		}
	);
}

/**
 * Keep the form's hidden filter fields and the address bar in step with the
 * filter bar, so that submitting new URLs, or sharing the address, keeps the
 * current filters.
 *
 * @param {Object} options
 */
function saveOptions( options ) {
	const url = new URL( location.href );
	Object.keys( options ).forEach( ( name ) => {
		const selector = 'form.mw-htmlform input[type="hidden"][name="' + name + '"]';
		Array.from( document.querySelectorAll( selector ) ).forEach( ( input ) => {
			input.value = options[ name ] ? '1' : '0';
		} );
		if ( options[ name ] ) {
			url.searchParams.set( name, '1' );
		} else {
			url.searchParams.delete( name );
		}
	} );
	history.replaceState( history.state, '', url.href );
}

function run( container ) {
	if ( container.dataset.versionCompareStarted ) {
		return;
	}
	container.dataset.versionCompareStarted = '1';

	const options = {
		hidediff: container.dataset.hidediff === '1',
		hidematch: container.dataset.hidematch === '1',
		ignoreversion: container.dataset.ignoreversion === '1'
	};
	const [ status1, status2 ] = [ 1, 2 ].map( () => {
		const status = document.createElement( 'div' );
		status.setAttribute( 'aria-live', 'polite' );
		return status;
	} );
	container.append( status1, status2 );

	Promise.all( [
		getVersionInfo( container.dataset.url1 || '', status1 ),
		getVersionInfo( container.dataset.url2 || '', status2 )
	] ).then( ( [ info1, info2 ] ) => {
		if ( info1 === null || info2 === null ) {
			return;
		}
		let table = compare.renderComparison( info1, info2, options );
		if ( container.dataset.filters === '1' ) {
			container.appendChild( filters.createFilterBar( options, ( newOptions ) => {
				const newTable = compare.renderComparison( info1, info2, newOptions );
				table.replaceWith( newTable );
				table = newTable;
				saveOptions( newOptions );
			} ) );
		}
		container.appendChild( table );
	} );
}

mw.hook( 'wikipage.content' ).add( ( $content ) => {
	$content.find( '.version-compare-result' ).each( ( i, container ) => run( container ) );
} );

module.exports = {
	fetchSiteinfo,
	getVersionInfo,
	saveOptions
};
