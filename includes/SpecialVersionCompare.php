<?php

use MediaWiki\Html\Html;

/**
 * Special:VersionCompare shows the form and a placeholder for the comparison.
 *
 * The wikis' siteinfo is fetched by the viewer's browser, so wikis that only
 * the viewer can reach, such as intranet wikis, can be compared too. See
 * resources/VersionCompare.js.
 */
class SpecialVersionCompare extends IncludableSpecialPage {

	public function __construct() {
		parent::__construct( 'VersionCompare' );
	}

	/**
	 * The output depends only on the parameters, so a page that transcludes
	 * this one can stay in the parser cache.
	 *
	 * @inheritDoc
	 */
	public function maxIncludeCacheTime() {
		return false;
	}

	/**
	 * @inheritDoc
	 */
	public function execute( $subPage ) {
		$request = $this->getRequest();
		$output = $this->getOutput();
		$this->setHeaders();
		$output->addModuleStyles( 'ext.VersionCompare.styles' );
		$output->addModules( 'ext.VersionCompare' );

		$url1 = trim( $request->getText( 'url1' ) );
		$url2 = trim( $request->getText( 'url2' ) );
		$filters = [
			'hidediff' => $request->getBool( 'hidediff' ),
			'hidematch' => $request->getBool( 'hidematch' ),
			'ignoreversion' => $request->getBool( 'ignoreversion' ),
		];

		if ( !$this->including() ) {
			$formDescriptor = [
				'urlfield1' => [
					'label-message' => 'version-compare-url-field-label-1',
					'class' => HTMLTextField::class,
					'cssclass' => 'version-compare-url-field',
					'default' => $url1,
					'name' => 'url1'
				],
				'urlfield2' => [
					'label-message' => 'version-compare-url-field-label-2',
					'class' => HTMLTextField::class,
					'cssclass' => 'version-compare-url-field',
					'default' => $url2,
					'name' => 'url2'
				],
			];
			// The filters are set from the filter bar above the comparison;
			// these keep them when new URLs are submitted.
			foreach ( $filters as $name => $value ) {
				$formDescriptor[$name . 'field'] = [
					'class' => HTMLHiddenField::class,
					'default' => $value ? '1' : '0',
					'name' => $name
				];
			}

			$htmlForm =
				HTMLForm::factory( 'ooui', $formDescriptor, $this->getContext() );
			$htmlForm->setMethod( 'get' );
			$htmlForm->addHeaderHtml(
				Html::element( 'p', [], $this->msg( 'version-compare-url-help' )->text() )
			);
			$htmlForm->prepareForm()->displayForm( false );
		}

		if ( $url1 === '' && $url2 === '' ) {
			return;
		}

		// An empty URL stands for the local wiki; the browser resolves it.
		$output->addHTML(
			Html::element( 'div', [
				'class' => 'version-compare-result',
				'data-url1' => $url1,
				'data-url2' => $url2,
				'data-hidediff' => $filters['hidediff'] ? '1' : '0',
				'data-hidematch' => $filters['hidematch'] ? '1' : '0',
				'data-ignoreversion' => $filters['ignoreversion'] ? '1' : '0',
				'data-filters' => $this->including() ? '0' : '1',
			] ) .
			Html::rawElement( 'noscript', [],
				Html::element( 'p', [ 'class' => 'error' ],
					$this->msg( 'version-compare-noscript' )->text()
				)
			)
		);
	}
}
