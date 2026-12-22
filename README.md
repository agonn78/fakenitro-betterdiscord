# FakeNitro — BetterDiscord (fork agonn)

Plugin BetterDiscord qui débloque côté client les avantages Nitro dans Discord : statut premium simulé, emojis/stickers du sélecteur, badges de profil, limite d'upload augmentée dans l'UI, thèmes de profil, et **stream en qualité Nitro** (déblocage adapté des patches Vencord/YABDP4Nitro).

> Fork local maintenu par **agonn**, basé sur le plugin FakeNitro pour BetterDiscord.

## Fonctionnalités

- **Statut Nitro simulé** : `premiumType`, `isPremium`, `canUsePremiumFeatures`, etc. forcés à vrai dans tout le client.
- **Emojis** : emojis animés et emojis custom utilisables depuis le sélecteur.
- **Upload** : limite d'envoi portée à 100 Mo dans l'interface (la limite réelle reste celle du serveur).
- **Badges** : badges Nitro, early supporter et Boost (durée réglable, rotation optionnelle) sur votre profil.
- **Stream qualité Nitro** : validateur `canStreamWithSettings` forcé à vrai, caps bitrate effacés sur la connexion (`updateVideoQuality`), suppression de l'upsell dans le modal Go Live — les options 1080p/1440p et hautes fréquences deviennent sélectionnables.
- **Thèmes de profil** : couleurs de thème personnalisées appliquées localement.

## Limites

Tout se passe côté client : les badges ne sont visibles que par les autres utilisateurs BetterDiscord, et Discord peut toujours refuser côté serveur un envoi ou une qualité qui dépasse vos droits réels.

## Installation

1. Copiez `FakeNitro.plugin.js` dans le dossier plugins de BetterDiscord :
   - Linux : `~/.config/BetterDiscord/plugins/`
   - Linux (Flatpak) : `~/.var/app/com.discordapp.Discord/config/BetterDiscord/plugins/`
   - Windows : `%APPDATA%/BetterDiscord/plugins/`
2. Redémarrez Discord si nécessaire.
3. Activez le plugin dans **Paramètres utilisateur → BetterDiscord → Plugins**.

Le plugin est autonome : aucune librairie externe n'est requise.

## Crédits

- Patch de qualité de stream adapté de **Vencord** (FakeNitro, GPL-3.0) et de **YABDP4Nitro** (OSL-3.0) — voir les commentaires dans le code.
- Fork et adaptations : **agonn**.

## Licence

Apache License 2.0 — voir le fichier [LICENSE](LICENSE).
