const filters = require( '../../resources/filters.js' );

QUnit.module( 'ext.VersionCompare.filters' );

function checkboxes( bar ) {
	return Array.from( bar.querySelectorAll( 'input[type="checkbox"]' ) );
}

QUnit.test( 'createFilterBar shows the initial values', ( assert ) => {
	const bar = filters.createFilterBar( { hidediff: true }, () => {} );
	assert.deepEqual( checkboxes( bar ).map( ( c ) => c.checked ), [ true, false, false ] );
	assert.true( bar.classList.contains( 'version-compare-filters' ) );
	assert.strictEqual( bar.getAttribute( 'aria-label' ), mw.msg( 'version-compare-filters' ) );
	assert.true( bar.textContent.includes( mw.msg( 'version-compare-ignore-version-field-label' ) ) );
} );

QUnit.test( 'createFilterBar reports every change with all three values', async ( assert ) => {
	const changes = [];
	const bar = filters.createFilterBar(
		{ hidediff: true },
		( options ) => changes.push( options )
	);
	// A click only fires change on a checkbox that is in the document.
	document.getElementById( 'qunit-fixture' ).appendChild( bar );
	const [ hidediff, hidematch, ignoreversion ] = checkboxes( bar );

	hidematch.click();
	ignoreversion.click();
	hidediff.click();
	// OOUI handles the native change event in a timeout.
	await new Promise( ( resolve ) => {
		setTimeout( resolve );
	} );

	assert.deepEqual( changes, [
		{ hidediff: true, hidematch: true, ignoreversion: false },
		{ hidediff: true, hidematch: true, ignoreversion: true },
		{ hidediff: false, hidematch: true, ignoreversion: true }
	] );
} );
