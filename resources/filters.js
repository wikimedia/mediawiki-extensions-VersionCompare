/**
 * The filter bar shown above the comparison table.
 */

const FILTERS = [
	{ name: 'hidediff', message: 'version-compare-hide-diff-field-label' },
	{ name: 'hidematch', message: 'version-compare-hide-match-field-label' },
	{ name: 'ignoreversion', message: 'version-compare-ignore-version-field-label' }
];

/**
 * @param {Object} options Initial filter values
 * @param {boolean} options.hidediff
 * @param {boolean} options.hidematch
 * @param {boolean} options.ignoreversion
 * @param {Function} onChange Called with all three filter values after any of them changes
 * @return {HTMLElement} The filter bar, a single row that wraps on narrow screens
 */
function createFilterBar( options, onChange ) {
	const current = {};
	const fields = FILTERS.map( ( filter ) => {
		current[ filter.name ] = !!options[ filter.name ];
		const checkbox = new OO.ui.CheckboxInputWidget( { selected: current[ filter.name ] } );
		checkbox.on( 'change', ( selected ) => {
			current[ filter.name ] = selected;
			onChange( Object.assign( {}, current ) );
		} );
		// The following messages are used here:
		// * version-compare-hide-diff-field-label
		// * version-compare-hide-match-field-label
		// * version-compare-ignore-version-field-label
		return new OO.ui.FieldLayout( checkbox, { label: mw.msg( filter.message ), align: 'inline' } );
	} );
	const bar = new OO.ui.HorizontalLayout( {
		items: fields,
		classes: [ 'version-compare-filters' ]
	} ).$element[ 0 ];
	bar.setAttribute( 'role', 'group' );
	bar.setAttribute( 'aria-label', mw.msg( 'version-compare-filters' ) );
	return bar;
}

module.exports = {
	createFilterBar
};
