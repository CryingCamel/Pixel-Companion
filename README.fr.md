<div align="center">

<img src="assets/logo.svg" width="88" height="88" alt="Pixel Companion Logo" />

# Pixel Companion

**Compagnons pixelisés vivant sur le bord supérieur de la zone de saisie IA (Codex / Antigravity / DeepSeek Harness / OpenCode Rune / Alma)**

[**简体中文**](./README.md) · [**English**](./README.en.md) · [**日本語**](./README.ja.md) · [**Français**](./README.fr.md)

<p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0--only-2563eb?style=flat-square" alt="License: GPL-3.0-only" /></a>
  <img src="https://img.shields.io/badge/Clients-Codex%20%7C%20Antigravity%20%7C%20DSH%20%7C%20OpenCode%20%7C%20Alma-0f172a?style=flat-square" alt="Clients pris en charge" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-1e293b?style=flat-square" alt="Plateforme : Windows" />
  <a href="./NOTICE"><img src="https://img.shields.io/badge/Attribution-NOTICE-7c3aed?style=flat-square" alt="Attribution Notice" /></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/hero-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/hero-light.png" />
  <img src="assets/screenshots/hero-dark.png" width="100%" alt="Aperçu de Pixel Companion" />
</picture>

<sub>Aperçu généré directement depuis le code front-end de ce dépôt sur une scène hors ligne ; aucune conversation réelle n’y figure.</sub>

</div>

> **Avertissement** : Pixel Companion est un projet communautaire dérivé indépendant publié sous licence `GPL-3.0-only`. Il n’est affilié ni soutenu par Google LLC, OpenAI, DeepSeek, Anomaly / OpenCode, Alma ou l’auteur original d’Obsidian Prism.

---

## Présentation

Pixel Companion installe sept personnages pixelisés et un accessoire déplaçable juste au-dessus du champ de saisie de votre client IA. Ce monorepo regroupe cinq adaptations dédiées :

- **Codex / ChatGPT Desktop** ([`packages/codex`](./packages/codex))
- **Google Antigravity** ([`packages/antigravity`](./packages/antigravity))
- **DeepSeek Harness (DSH)** ([`packages/dsh`](./packages/dsh))
- **OpenCode (Rune) Desktop (aperçu initial)** ([`packages/opencode`](./packages/opencode)) — uniquement pour le client natif Rust/GPU OpenCode (Rune) sous Windows (non compatible avec la version Electron ni le TUI)
- **Alma Desktop** ([`packages/alma`](./packages/alma)) — client bureau natif Alma sous Windows (`Alma.exe` / `MyGoWindow`)

Issu du moteur de mascottes d’[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism), ce projet isole et enrichit l’expérience avec une configuration individuelle par personnage, une déambulation autonome avec sauts entre tours, un éditeur de disposition par défaut, un panneau visuel des durées et probabilités, une interpolation hybride 60fps + cadence rétro 100ms, un glisser-déposer sans latence et l’adaptation automatique aux thèmes clair/sombre du client.

---

## Comparatif des cinq clients

| Critère | Codex Desktop (`packages/codex`) | Antigravity (`packages/antigravity`) | DeepSeek Harness (`packages/dsh`) | OpenCode (Rune) (`packages/opencode`) | Alma Desktop (`packages/alma`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Architecture** | Fenêtre Electron transparente sans bordure + suivi UI Automation Windows | Démon Sidecar natif + injection CDP à chaud (sans modifier `app.asar`) | Plugin client natif assemblé en un seul `client.js` | Fenêtre Electron transparente + suivi AccessKit UIA + flux SSE local `/api/event` | Fenêtre Electron transparente + suivi UIA Per-Monitor V2 DPI + pont REST/WS local (sans modifier Alma) |
| **Chef par défaut** | Dragon blanc GPT (commutable) | Bascule automatiquement selon le modèle (Claude / Gemini / GPT / DeepSeek) | Baleine bleue DeepSeek (suit le sélecteur de modèle) | Bascule selon le modèle et le niveau de raisonnement de la session (Claude / Gemini / GPT / DeepSeek) | Bascule selon le modèle et le niveau de raisonnement de la session (Claude / Gemini / GPT / DeepSeek) |
| **Synchronisation chat** | Suivi de saisie et barre latérale, rebond à la rétraction, évitement du bandeau de fichiers modifiés | Frappe, envoi, saynètes de commandes slash, streaming/fin/erreur, copie de code, fichiers modifiés, changement de modèle, retrait `peek` | Frappe, envoi, commandes slash, streaming/tâches longues/erreurs, copie de code, fichiers modifiés, changement de modèle, retrait `peek` | Frappe, envoi, saynètes compaction/slash, streaming/tâches longues/erreurs, fichiers modifiés, modèle/effort, retrait `peek` (repli automatique sur UIA sans service local) | Frappe, envoi, ressort GPU à rebond élastique pour pièces jointes/multilignes, zoom adaptatif sur champ étroit, saynètes compaction/plan/goal/swarm, streaming/erreurs, retrait `peek` sur menus & approbations (repli UIA) |
| **Stockage config** | `%APPDATA%\Codex Pixel Companion\config.json` | `~/.gemini/config/pixel-companion.json` (sync multi-fenêtres) | `localStorage` (`pixel-companion:config:v1`, sync inter-fenêtres) | `%APPDATA%\OpenCode Pixel Companion\config.json` | `%APPDATA%\Alma Pixel Companion\config.json` |
| **Prérequis** | Windows 10/11 x64, Node.js 22.12+, PowerShell 7 | Windows (compatible macOS/Linux), Node.js 22.12+ (aucune dépendance npm) | DeepSeek Harness Windows (Node.js 22+ uniquement pour reconstruire) | Windows 10/11 x64, OpenCode (Rune) natif, Node.js 22.12+, PowerShell 7 / 5.1 | Windows 10/11 x64, Alma natif, Node.js 22.12+, PowerShell 7 / 5.1 |

---

## Fonctionnalités

### 1. Sept personnages et trois accessoires
- **Quatre personnages principaux** : Crabe Clawd, Chat violet, Dragon blanc GPT, Baleine bleue DeepSeek.
- **Trois mini-crabes** : Cow-boy, Lunettes noires, Sorcier.
- **Trois accessoires déplaçables** : Cactus, Lampe de bureau, Sablier (ou mode `Auto`).
- Par défaut, toute l’équipe est active (`quad-minis`) avec le sablier à gauche, le mode arc-en-ciel activé sur le chat violet et trois empilements préparés (`cowboy → whale`, `shades → cat`, `wizard → clawd`).

### 2. Personnalisation individuelle et menu contextuel adaptatif

Un clic droit sur n’importe quel personnage ou accessoire ouvre le menu. Le menu, la barre d’édition et le panneau de réglages suivent instantanément le thème clair ou sombre du client sans rechargement.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/menu-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/menu-light.png" />
    <img src="assets/screenshots/menu-dark.png" width="100%" alt="Menu contextuel adaptatif clair/sombre" />
  </picture>
</p>

- **Apparence et posture** : choix individuel entre `Pixel original` et `Halo doux` (lueur bleu pâle), ainsi que la posture au repos.
- **Actions et animations** : offrir un donut ou un café, lancer le personnage en l’air, ou verrouiller une animation de repos (mouvements signatures comme le souffle de feu, le jet d’eau, le portage aux pinces, la toilette du chat, plus quatre catégories d’animations).
- **Effets et mode arc-en-ciel** : activation par personnage, choix du symbole (`Original`, `Aléatoire`, `Cœur`, `Étoile`, `Note`) avec aperçu immédiat, et mode arc-en-ciel dédié pour le chat violet.
- **Interactions de groupe** : interaction aléatoire, empilement en tour, rassemblement au sol, saynète en duo, effet arc-en-ciel, changement de chef, sieste collective, réveil et retour à la disposition par défaut.

### 3. Panneau « Réglages personnalisés… »

Accessible en bas du menu contextuel, il applique chaque changement en direct :

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/settings-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/settings-light.png" />
    <img src="assets/screenshots/settings-dark.png" width="100%" alt="Panneau de réglages personnalisés" />
  </picture>
</p>

- **Cycles et cadence** : durée d’activité (`0.5–30 min`), durée de repos (`0.5–20 min`), intervalle d’actions/effets (`0.5–10 s`), intervalle de marche (`1–20 s`).
- **Poids de 7 catégories d’interactions (`0–100`)** : pourcentages normalisés affichés en temps réel (`0` désactive la catégorie).
- **Répartition des 4 symboles aléatoires (`0–100`)** : Original, Cœur, Étoile et Note.
- **4 préréglages rapides** (Équilibré, Animé, Calme, Festival d’effets), compte à rebours de phase, bascule immédiate activité/repos et réinitialisation.

### 4. Éditeur de disposition et rendu hybride 60fps
- **Éditeur de disposition** : déplacez et empilez librement les personnages et l’accessoire pour définir la formation de démarrage et de repos.
- **60fps fluide + sprites 100ms** : la marche, les sauts et les transferts entre tours tournent à 60fps à la demande via `requestAnimationFrame` (mise en veille automatique au repos), tandis que les images pixelisées conservent leur cadence rétro de `100ms`.
- **Glisser-déposer sans latence** : seuils légers (`3px` / `2px`), suivi synchrone avec inclinaison amortie, maintien des ombres et du halo doux pendant le déplacement, et traînée d’étincelles arc-en-ciel en déplaçant le chat violet en mode arc-en-ciel.

---

## Installation et désinstallation

Les cinq clients sont regroupés dans ce seul dépôt. Vous pouvez télécharger uniquement l’archive de votre client depuis [GitHub Releases](https://github.com/CryingCamel/Pixel-Companion/releases) (extrayez d’abord l’archive complète avant d’exécuter le script), ou cloner le dépôt et ouvrir le dossier correspondant sous `packages/`. Pour **DeepSeek Harness**, l’installation directe via npm / la boutique de plugins est également disponible.

### Google Antigravity (`packages/antigravity`)
```powershell
cd packages\antigravity
pwsh -File .\Install.ps1
```
- Si vous utilisez **Obsidian Prism**, désactivez sa mascotte intégrée pour éviter tout chevauchement.
- Désinstallation depuis la page des plugins d’Antigravity ou avec `pwsh -File .\Uninstall.ps1`.

### Codex / ChatGPT Desktop (`packages/codex`)
```powershell
cd packages\codex
pwsh -File .\Install.ps1
```
- Déploie l’exécutable dans `%LOCALAPPDATA%\Codex Pixel Companion` et enregistre la tâche planifiée utilisateur « Codex Pixel Companion ». Les préférences sont enregistrées dans `%APPDATA%\Codex Pixel Companion\config.json` (migration automatique depuis l’ancien `%APPDATA%\Prism Companion\config.json`).

### DeepSeek Harness (`packages/dsh` / npm `dsh-pixel-companion`)
- **Version Desktop (recommandée)** : ouvrez **Paramètres → Plugins / Boutique de plugins**, recherchez **`dsh-pixel-companion`**, installez-le, activez-le puis rechargez la fenêtre (`Ctrl+R`).
- **Version Web** : une seule commande suffit :
  ```bash
  dsh plugin --profile web add dsh-pixel-companion
  ```
- **Installation locale (hors ligne / développement)** : placez `packages\dsh` dans un dossier permanent, lancez `pwsh -File .\Install.ps1`, puis installez-le depuis **Paramètres → Plugins → Installer depuis un dossier local**.

### OpenCode (Rune) Desktop (`packages/opencode`, aperçu `v0.1.0`)
```powershell
cd packages\opencode
pwsh -File .\Install.ps1
```
> Sans PowerShell 7, utilisez Windows PowerShell 5.1 : `powershell -ExecutionPolicy Bypass -File .\Install.ps1`.

- Uniquement pour le client bureau natif Windows **OpenCode (Rune)** (Rust/GPU, `opencode-desktop.exe`) — **non compatible avec la version bureau Electron ni le mode terminal TUI**. Il s’agit d’un premier portage `v0.1.0` testé sur Windows 10/11 x64 mono-écran ; en cas de décalage multi-DPI ou de fenêtre contextuelle non évitée, ouvrez une Issue.
- N’altère pas les fichiers d’OpenCode, déploie l’exécutable dans `%LOCALAPPDATA%\OpenCode Pixel Companion` et enregistre la tâche planifiée utilisateur « OpenCode Pixel Companion ». Suit les nœuds sémantiques AccessKit et se connecte au flux SSE local `/api/event` via `%USERPROFILE%\.config\opencode\service.json` (avec repli automatique sur UIA si le service local est indisponible). Préférences stockées dans `%APPDATA%\OpenCode Pixel Companion\config.json`.
- Désinstallation : `pwsh -File .\Uninstall.ps1` (ou `powershell -ExecutionPolicy Bypass -File .\Uninstall.ps1` ; ajoutez `-RemoveConfig` pour supprimer aussi la configuration).

### Alma Desktop (`packages/alma`, `v0.1.0`)
```powershell
cd packages\alma
pwsh -File .\Install.ps1
```
> Sans PowerShell 7, utilisez Windows PowerShell 5.1 : `powershell -ExecutionPolicy Bypass -File .\Install.ps1`.

- Conçu pour le client bureau natif Windows 10/11 x64 **Alma** (`Alma.exe` / `MyGoWindow`) sans modifier ses fichiers. Déploie l’exécutable dans `%LOCALAPPDATA%\Alma Pixel Companion` (en nettoyant automatiquement les anciens dossiers `runtime-*` après mise à jour) et enregistre la tâche planifiée utilisateur « Alma Pixel Companion ».
- Suivi UIA Per-Monitor V2 DPI dégageant les pièces jointes internes tout en ignorant les suggestions hors cadre, physique de ressort GPU à rebond élastique sans `setBounds`, zoom adaptatif sur zone étroite et pont WebSocket local (`http://127.0.0.1:23001`, surchargeable via `ALMA_SERVER_URL`) pour le thème, le streaming et les approbations. Préférences enregistrées dans `%APPDATA%\Alma Pixel Companion\config.json`.
- Désinstallation : `pwsh -File .\Uninstall.ps1` (ajoutez `-RemoveConfig` pour supprimer aussi la configuration).

---

## Laisser votre IA l’installer pour vous

Vous pouvez aussi demander directement à votre assistant IA (Codex, Antigravity, DeepSeek Harness, OpenCode ou Alma) de s’occuper de l’installation et des vérifications. Envoyez-lui l’adresse du dépôt `https://github.com/CryingCamel/Pixel-Companion` (ou l’archive correspondant à votre client depuis [Releases](https://github.com/CryingCamel/Pixel-Companion/releases)), puis collez ce message :

```text
Merci d’installer Pixel Companion (dépôt : https://github.com/CryingCamel/Pixel-Companion ; si j’ai joint une archive ZIP ou un dossier local, utilise-le en priorité).

Choisis automatiquement la procédure adaptée au client dans lequel tu tournes :
1. Google Antigravity : utilise packages/antigravity, lance Install.ps1, vérifie Node.js 22+ et DevToolsActivePort (et rappelle-moi de désactiver la mascotte intégrée d’Obsidian Prism s’il est installé).
2. Codex / ChatGPT Desktop : utilise packages/codex, vérifie Node.js 22.12+ et PowerShell 7, puis lance Install.ps1.
3. DeepSeek Harness : sur Desktop, guide-moi pour installer `dsh-pixel-companion` depuis Paramètres -> Plugins (ou vérifie packages/dsh avec Install.ps1 pour l’installation locale) ; sur Web, exécute `dsh plugin --profile web add dsh-pixel-companion`.
4. OpenCode : vérifie d’abord qu’il s’agit bien du client natif Windows OpenCode (Rune) (`opencode-desktop.exe`, ni Electron ni TUI), puis utilise packages/opencode, vérifie Node.js 22.12+ et PowerShell 7/5.1, lance Install.ps1 et vérifie que les compagnons s’affichent au-dessus du champ de saisie.
5. Alma : utilise packages/alma, vérifie Node.js 22.12+ et PowerShell 7/5.1, lance Install.ps1 pour compiler ComposerBounds.exe et FollowAlma.exe et vérifie que les compagnons s’affichent proprement au-dessus du champ de saisie d’Alma.

Vérifie ensuite l’installation et indique clairement toute action manuelle ou redémarrage encore nécessaire.
```

---

## Licence et remerciements

Publié sous **GPL-3.0-only** (Copyright © 2026 [CryingCamel](https://github.com/CryingCamel)). Voir [`LICENSE`](./LICENSE), [`NOTICE`](./NOTICE) et [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

- **Amont principal** : [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism) (`GPL-3.0-only`, base `b41db8ab`) ainsi que ses projets MIT / inspirations amont ([0DNANCY/agy-claude-style](https://github.com/0DNANCY/agy-claude-style), [wp3171216237/dsh-TUI](https://github.com/wp3171216237/dsh-TUI), [claudenoshujin/claude-web](https://github.com/claudenoshujin/claude-web)).
- **Optimisations 60fps et glisser-déposer sans latence** : merci à **[NandaNg314](https://github.com/NandaNg314)** pour ses améliorations d’interpolation 60fps à la demande, de glisser-déposer sans latence avec inclinaison amortie et de traînée d’étincelles arc-en-ciel, fusionnées tout en conservant la cadence pixel `100ms` d’origine.

---

## Contribuer et échanger

- **Ouvrir une [Issue](https://github.com/CryingCamel/Pixel-Companion/issues)** : signaler un bug, un souci d’affichage/thème, ou proposer de nouvelles animations et adaptations pour d’autres clients IA.
- **Proposer une [Pull Request](https://github.com/CryingCamel/Pixel-Companion/pulls)** : correctifs, finitions, traductions ou nouveaux adaptateurs sont les bienvenus — précisez simplement la portée du changement et le client testé.
