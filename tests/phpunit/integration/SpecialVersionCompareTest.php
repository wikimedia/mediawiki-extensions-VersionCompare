<?php

use MediaWiki\Http\HttpRequestFactory;
use MediaWiki\Request\FauxRequest;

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

	protected function newSpecialPage() {
		return new SpecialVersionCompare();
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
	}

	public function testNoComparisonWithoutUrls() {
		[ $html ] = $this->executeSpecialPage( '', new FauxRequest( [] ) );
		$this->assertStringNotContainsString( 'version-compare-result', $html );
	}
}
