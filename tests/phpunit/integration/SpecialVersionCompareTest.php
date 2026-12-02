<?php

use MediaWiki\Http\HttpRequestFactory;
use MediaWiki\MainConfigNames;
use MediaWiki\Parser\ParserOptions;
use MediaWiki\Request\FauxRequest;
use MediaWiki\Title\Title;

/**
 * @covers \SpecialVersionCompare
 * @group Database
 */
class SpecialVersionCompareTest extends SpecialPageTestBase {

	protected function setUp(): void {
		parent::setUp();
		$factory = $this->createNoOpMock( HttpRequestFactory::class );
		$this->setService( 'HttpRequestFactory', $factory );
	}

	private bool $including = false;

	protected function newSpecialPage() {
		$page = new SpecialVersionCompare();
		$page->including( $this->including );
		return $page;
	}

	public function testRendersPlaceholderWithoutFetching() {
		// The no-op HttpRequestFactory mock fails the test if any method is called.
		[ $html ] = $this->executeSpecialPage( '', new FauxRequest( [
			'url1' => 'https://a.example.org/w/api.php',
			'url2' => 'https://b.example.org/w/api.php',
		] ) );
		$this->assertStringContainsString( 'version-compare-result', $html );
	}

	public function testPassesUrlsAndOptionsToTheBrowserEscaped() {
		[ $html ] = $this->executeSpecialPage( '', new FauxRequest( [
			'url1' => 'https://a.example.org/w/api.php?x="><script>alert(1)</script>',
			'hidediff' => '1',
		] ) );
		$this->assertStringNotContainsString( '<script>alert(1)', $html );
		$this->assertStringContainsString(
			'data-url1="https://a.example.org/w/api.php?x=&quot;&gt;&lt;script&gt;',
			$html
		);
		$this->assertStringContainsString( 'data-url2=""', $html );
		$this->assertStringContainsString( 'data-hidediff="1"', $html );
		$this->assertStringContainsString( 'data-hidematch="0"', $html );
		$this->assertStringContainsString( '(version-compare-noscript)', $html );
		$this->assertStringContainsString( 'data-filters="1"', $html );
	}

	public function testFiltersAreHiddenFieldsInTheForm() {
		[ $html ] = $this->executeSpecialPage( '', new FauxRequest( [
			'url2' => 'https://a.example.org/w/api.php',
			'hidematch' => '1',
		] ) );
		$this->assertStringNotContainsString( 'type="checkbox"', $html );
		$this->assertSame( 1, substr_count( $html, '(version-compare-url-help)' ) );
		$this->assertMatchesRegularExpression(
			'/<input[^>]*type="hidden"[^>]*name="hidematch"[^>]*value="1"|' .
				'<input[^>]*name="hidematch"[^>]*type="hidden"[^>]*value="1"/',
			$html
		);
		$this->assertMatchesRegularExpression( '/<input[^>]*name="hidediff"[^>]*value="0"/', $html );
	}

	public function testNoFilterBarWhenIncluded() {
		$this->including = true;
		[ $html ] = $this->executeSpecialPage( '', new FauxRequest( [
			'url2' => 'https://a.example.org/w/api.php',
		] ) );
		$this->assertStringContainsString( 'data-filters="0"', $html );
	}

	public function testNoComparisonWithoutUrls() {
		[ $html ] = $this->executeSpecialPage( '', new FauxRequest( [] ) );
		$this->assertStringNotContainsString( 'version-compare-result', $html );
	}

	public function testTranscludingPageStaysCacheable() {
		$this->overrideConfigValue( MainConfigNames::MiserMode, false );
		$parser = $this->getServiceContainer()->getParserFactory()->create();

		$output = $parser->parse(
			'{{Special:VersionCompare|url2=https://a.example.org/w/api.php}}',
			Title::makeTitle( NS_MAIN, 'VersionCompareTest' ),
			ParserOptions::newFromAnon()
		);

		$this->assertStringContainsString( 'version-compare-result', $output->getContentHolderText() );
		$this->assertGreaterThan( 0, $output->getCacheExpiry() );
	}
}
