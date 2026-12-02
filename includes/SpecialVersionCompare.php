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
	 * @inheritDoc
	 */
	public function execute( $subPage ) {
		$request = $this->getRequest();
		$output = $this->getOutput();
		$this->setHeaders();
		$output->addModules( 'ext.VersionCompare' );

		$url1 = trim( $request->getText( 'url1' ) );
		$url2 = trim( $request->getText( 'url2' ) );

		if ( !$this->including() ) {
			$formDescriptor = [
				'urlfield1' => [
					'label-message' => 'version-compare-url-field-label-1',
					'help-message' => 'version-compare-url-field-help-1',
					'class' => HTMLTextField::class,
					'default' => $url1,
					'name' => 'url1'
				],
				'urlfield2' => [
					'label-message' => 'version-compare-url-field-label-2',
					'help-message' => 'version-compare-url-field-help-2',
					'class' => HTMLTextField::class,
					'default' => $url2,
					'name' => 'url2'
				],
				'hidedifffield' => [
					'label-message' => 'version-compare-hide-diff-field-label',
					'class' => HTMLCheckField::class,
					'default' => false,
					'name' => 'hidediff'
				],
				'hidematchfield' => [
					'label-message' => 'version-compare-hide-match-field-label',
					'class' => HTMLCheckField::class,
					'default' => false,
					'name' => 'hidematch'
				],
				'ignoreversionfield' => [
					'label-message' => 'version-compare-ignore-version-field-label',
					'class' => HTMLCheckField::class,
					'default' => false,
					'name' => 'ignoreversion'
				],
			];

			$htmlForm =
				HTMLForm::factory( 'ooui', $formDescriptor, $this->getContext() );
			$htmlForm->setMethod( 'get' );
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
				'data-hidediff' => $request->getBool( 'hidediff' ) ? '1' : '0',
				'data-hidematch' => $request->getBool( 'hidematch' ) ? '1' : '0',
				'data-ignoreversion' => $request->getBool( 'ignoreversion' ) ? '1' : '0',
			] ) .
			Html::rawElement( 'noscript', [],
				Html::element( 'p', [ 'class' => 'error' ],
					$this->msg( 'version-compare-noscript' )->text()
				)
			)
		);
	}
}
