# Compta-Pro — audit sécurité (branche de travail)

## Portée et statut

- Branche : `security-audit-2026-12`
- Aucune modification de `main`.
- Aucun déploiement Firebase effectué.
- Les règles de ce dossier ne doivent pas être publiées avant les tests décrits ci-dessous.

## Corrections déjà apportées sur cette branche

1. La lecture de `users` est limitée au profil de l'utilisateur connecté ou au patron de la même entreprise.
2. L'application n'écoute la collection `users` pour afficher l'équipe que lorsque le compte connecté est un patron. Le vendeur ne lance plus cette requête.
3. Les dates des mouvements de stock sont désormais vérifiées avec le même contrôle de format que les dates de paiements et dépenses.

## Points encore ouverts — ne pas considérer l'audit comme terminé

1. Plusieurs actions affichent un message de réussite sans attendre la confirmation de Firestore. La fonction `put()` absorbe actuellement les erreurs, et certaines suppressions sont aussi lancées sans attendre leur résultat. Il faut corriger les gestionnaires d'événements pour afficher la réussite uniquement après une écriture confirmée.
2. Les ventes sont écrites comme plusieurs documents de mouvement distincts, pas dans une transaction atomique. Une panne au milieu d'un panier peut enregistrer seulement une partie de la vente.
3. Le contrôle du stock disponible est fait dans le navigateur. Les règles Firestore ne garantissent pas qu'une vente concurrente ne rende pas le stock négatif. Une transaction fiable côté serveur ou une refonte transactionnelle sera nécessaire pour cette garantie.
4. La vérification de date actuelle contrôle le format YYYY-MM-DD, pas la validité calendaire (par exemple, elle ne rejette pas nécessairement le 31 février).
5. Les règles n'ont pas encore été compilées ni testées avec le simulateur/emulator Firebase.

## Matrice de tests à exécuter avant toute publication

Utiliser des comptes de test et des données fictives, jamais les comptes ou données réels des commerçants.

| Scénario | Résultat attendu |
|---|---|
| Utilisateur non connecté lit un produit | Refus |
| Utilisateur connecté avec e-mail non vérifié lit une donnée | Refus |
| Vendeur A lit les produits de son entreprise | Autorisé |
| Vendeur A lit les profils des autres membres | Refus |
| Vendeur A lit son propre profil | Autorisé |
| Vendeur A liste les profils de l'équipe | Refus |
| Patron lit les profils de son entreprise | Autorisé |
| Membre d'une autre entreprise lit produits, mouvements, tiers ou dépenses | Refus |
| Vendeur crée un mouvement valide pour un produit existant | Autorisé |
| Vendeur crée/modifie/supprime un produit | Refus |
| Vendeur lit ou écrit les dépenses | Refus |
| Vendeur supprime un autre profil | Refus |
| Patron retire un vendeur de sa propre entreprise | Autorisé |
| Invitation expirée ou déjà utilisée | Refus |
| Invitation valable utilisée avec profil vendeur dans le même batch | Autorisé |
| Mouvement avec date mal formée ou produit inexistant | Refus |
| Dépense avec montant nul/négatif ou date mal formée | Refus |

## Procédure de validation sur téléphone

1. Ouvrir Firebase Console et sélectionner le projet Compta-Pro.
2. Ne pas appuyer sur « Publier » dans l'onglet Règles pendant cet audit.
3. Le test le plus fiable nécessite Firebase Emulator Suite / tests automatisés. Le simulateur de règles de la console peut aider pour des lectures/écritures simples, mais il ne suffit pas à valider les opérations atomiques `getAfter()` utilisées lors de l'inscription et de l'utilisation d'une invitation.
4. Après les tests automatisés, faire une revue des changements puis seulement décider d'une publication contrôlée.

## Limite actuelle

Cette branche est un candidat de correction, pas une preuve de sécurité. L'absence d'erreur visible dans l'éditeur Firebase ne remplace pas les tests d'accès avec plusieurs rôles et plusieurs entreprises.


## Travaux complémentaires du 27 décembre 2026

- Les écritures Firestore de création produit + stock initial et les ventes multi-lignes utilisent désormais un batch atomique.
- Les messages de réussite attendent la confirmation de Firebase ; les erreurs sont affichées dans les zones de message.
- Les suppressions attendent aussi la confirmation. Les suppressions en lots sont découpées pour rester sous la limite de 500 opérations par batch.
- La vérification de l'existence du produit utilise `getAfter()`, afin de prendre en charge un produit créé dans le même batch que son stock initial tout en limitant les lectures de règles.
- Ajout d'une configuration Firebase Emulator, d'un jeu de tests automatisés et d'un workflow GitHub Actions.
- Tests automatisés couvrant désormais : accès non authentifié, e-mail non vérifié, séparation patron/vendeur, séparation inter-entreprises, création de mouvements, restrictions produits/dépenses, stock initial atomique et invitation vendeur à usage unique/expiration.

## Validation technique

- Vérification statique de syntaxe JavaScript : aucune erreur détectée dans le script intégré à `index.html` ni dans le fichier de tests.
- Fichiers JSON `package.json` et `firebase.json` valides.
- Un premier passage GitHub Actions a terminé les étapes d'installation et de tests avec succès avant l'ajout des tests d'invitation. Les tests élargis doivent être confirmés par un nouveau passage.
- Les règles Firestore n'ont pas été publiées. L'application publique n'a pas été modifiée.


## Résultats confirmés

- GitHub Actions sur le commit `50c2410d2401e92fc2f4e220f07a81ff009d8cbc` : **13 tests réussis, 0 échec**.
- Les tests incluent la création atomique du compte patron + entreprise, l'inscription vendeur avec invitation à usage unique, les permissions par rôle, l'isolation entre entreprises, le stock initial atomique et un panier de 12 lignes.
- Les suppressions liées (produit + mouvements, tiers + règlements) sont désormais groupées dans une seule opération atomique. Au-delà de 500 documents, l'opération est refusée plutôt que partiellement exécutée.

## Limites qui restent à traiter avant publication

- Les tests sont exécutés dans l'émulateur Firebase, pas sur le projet Firebase de production.
- Le contrôle du stock reste côté navigateur : des ventes concurrentes peuvent encore dépasser le stock disponible. Une transaction serveur / Cloud Function est nécessaire pour garantir ce point.
- Le contrôle de date vérifie le format `YYYY-MM-DD`, mais pas toutes les dates calendaires impossibles.
- Les suppressions de produits peuvent effacer l'historique de mouvements associé, comme dans le comportement existant. Une politique d'archivage plutôt que de suppression mérite une décision produit.
- App Check, ses domaines autorisés et son enforcement dans le projet réel restent à vérifier séparément.

**Conclusion :** les 13 tests d'émulateur passent. Cela valide les scénarios couverts, pas l'ensemble de la sécurité ni la configuration de production. Ne pas déployer les règles sans revue finale et test contrôlé du projet réel.
