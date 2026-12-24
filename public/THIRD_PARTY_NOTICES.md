# Third-Party-Notices

nit-x selbst steht unter der MIT-Lizenz; der Lizenztext liegt im Repository in `LICENSE`. Die unten aufgeführten Drittkomponenten bleiben unter ihren jeweiligen Lizenzen.

Diese Datei und das Verzeichnis `licenses/` werden durch `npm run build` unverändert nach `dist/` kopiert. In einer bereitgestellten Installation sind sie deshalb unter `/THIRD_PARTY_NOTICES.md` und `/licenses/` verfügbar. Die Versionsangaben beziehen sich auf `package-lock.json` beziehungsweise bei Bergamot auf die in `bergamot/NOTICE.txt` dokumentierte Version und müssen bei Updates zusammen mit den Lizenztexten überprüft werden.

## Im Produktions-Build enthaltene Komponenten

| Komponente | Verwendete Version | Lizenz | Lizenztext |
| --- | --- | --- | --- |
| React, React DOM und Scheduler | 19.3.1, 19.3.1 und 0.28.0 | MIT | [React-LICENSE.txt](licenses/React-LICENSE.txt) |
| DOMPurify | 3.5.2 | Apache-2.0 gewählt; alternativ MPL-2.0 | [Apache-2.0](licenses/DOMPurify-Apache-2.0.txt), [MPL-2.0](licenses/DOMPurify-MPL-2.0.txt) |
| Regenerator Runtime, in DOMPurify gebündelt | Bestandteil von DOMPurify 3.5.2 | MIT | [Babel-Regenerator-LICENSE.txt](licenses/Babel-Regenerator-LICENSE.txt) |
| Lucide React einschließlich der darin genannten Feather-Icons | 1.96.0 | ISC; Feather-Icons: MIT | [Lucide-LICENSE.txt](licenses/Lucide-LICENSE.txt) |
| Vite, Modulepreload-Polyfill | 8.4.5 | MIT | [Vite-LICENSE.txt](licenses/Vite-LICENSE.txt) |
| vite-plugin-pwa, Client-Registrierung | 2.0.0 | MIT | [Vite-PWA-LICENSE.txt](licenses/Vite-PWA-LICENSE.txt) |
| Workbox Core, Precaching, Routing, Strategies und Window | 7.4.1 | MIT | [Workbox-LICENSE.txt](licenses/Workbox-LICENSE.txt) |
| Bergamot Translator einschließlich Worker und WASM-Engine | 0.4.9 | MPL-2.0 | [MPL-2.0](licenses/Bergamot-MPL-2.0.txt), [Quell- und Modellhinweise](bergamot/NOTICE.txt) |
| Bergamot-Sprachmodelle, bei Bedarf von der offiziellen Registry geladen | Zur Laufzeit nachgeladen und gecacht | CC BY-SA 4.0 | [CC BY-SA 4.0](licenses/Bergamot-CC-BY-SA-4.0.txt), [Attribution](bergamot/NOTICE.txt) |
| Inter, extern über Google Fonts eingebunden | Zur Laufzeit von Google Fonts geladen | SIL OFL 1.1 | [Inter-OFL-1.1.txt](licenses/Inter-OFL-1.1.txt) |

Die Datei `Vite-LICENSE.txt` enthält die Lizenz des Vite-Kerns einschließlich des ausgelieferten Modulepreload-Polyfills. Die weiteren, ausschließlich im Vite-Build-Werkzeug gebündelten Abhängigkeiten sind nicht Bestandteil des Application-Bundles.

## Lizenzwahl bei DOMPurify

DOMPurify 3.5.2 wird unter den Alternativen `MPL-2.0 OR Apache-2.0` angeboten. Für die Distribution durch nit-x wird **Apache License 2.0** gewählt. Der ursprüngliche Lizenzheader von DOMPurify nennt „(c) Cure53 and other contributors“ und verweist auf die beiden Lizenzen. Beide Lizenztexte sind zur vollständigen Dokumentation beigelegt; für die hier gewählte Distribution ist der Apache-2.0-Text maßgeblich. Diese Wahl ändert nicht die MIT-Lizenz des übrigen Projekts.

## Bergamot-Engine und Sprachmodelle

Die Engine-Dateien `bergamot/translator.js` und `bergamot/worker/*` sind unveränderte Bestandteile des offiziellen npm-Pakets `@browsermt/bergamot-translator` 0.4.9. Quellcode und Versionshinweise sind in `bergamot/NOTICE.txt` verlinkt; die Engine steht dateiweise unter MPL-2.0. Die MIT-Lizenz des übrigen nit-x-Codes wird dadurch nicht geändert.

`bergamot/registry.json` stammt aus der offiziellen Bergamot-Registry und enthält 20 direkte Sprachpaare. Die eigentlichen Modelle werden erst bei Nutzung von den dort genannten Servern geladen und sind nicht Bestandteil des Repositories oder des Precaches. Vom Bergamot-Projekt erstellte Modelle stehen unter CC BY-SA 4.0; die Attribution umfasst das Bergamot-Projekt mit University of Edinburgh, Charles University, University of Sheffield, University of Tartu und Mozilla. Beitragstexte werden lokal verarbeitet und von der Integration nicht hochgeladen.

## Reine Build-Abhängigkeiten

Weitere als `dev` gekennzeichnete Abhängigkeiten sind nicht Bestandteil der ausgelieferten SPA, soweit sie oben nicht ausdrücklich genannt sind. Dazu gehören unter anderem TypeScript (Apache-2.0), Lightning CSS (MPL-2.0), Pakete unter BlueOak-1.0.0 und `caniuse-lite` (CC-BY-4.0). Die vollständige Abhängigkeitsauflösung und ihre Lizenzmetadaten stehen in `package-lock.json`; die Lizenztexte befinden sich in den jeweiligen npm-Paketen. Bei einer separaten Weitergabe dieser Werkzeuge oder von `node_modules` sind deren jeweilige Lizenz- und Attribution-Pflichten gesondert zu erfüllen.

Die Schrift Inter wird derzeit nicht als Datei mit nit-x verteilt, sondern zur Laufzeit von Google Fonts geladen. Wird sie später selbst gehostet oder weitergegeben, muss insbesondere die SIL OFL 1.1 einschließlich ihres Copyright-Hinweises mit der Schrift verteilt werden; die Schrift selbst bleibt dann unter der SIL OFL 1.1.
