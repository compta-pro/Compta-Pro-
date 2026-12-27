# Compta-Pro — audit sécurité et fiabilité

## Périmètre et protection

- Tous les changements sont isolés sur la branche `security-audit-2026-12`.
- La branche `main` et l'application publique n'ont pas été modifiées.
- Aucune règle Firebase n'a été publiée et aucune donnée réelle n'a été modifiée.
- Les tests utilisent le projet fictif `demo-compta-pro` dans l'émulateur.

## Corrections présentes sur la branche

1. Isolation des données par entreprise et contrôle des rôles patron/vendeur dans les règles Firestore.
2. Lecture des profils d'équipe réservée au patron ; le vendeur ne lance plus cette requête.
3. Validation des champs et des types pour produits, mouvements, tiers, paiements, dépenses et invitations.
4. Création entreprise/profil patron et inscription vendeur/invitation prises en charge par des lots atomiques.
5. Création d'un produit et de son stock initial dans un seul lot ; panier de vente multi-lignes atomique.
6. Les messages de réussite attendent la confirmation de Firestore et les erreurs sont remontées à l'interface.
7. Suppressions liées regroupées atomiquement, avec refus des lots dépassant 500 documents.
8. La suppression d'un produit qui possède des mouvements est désormais bloquée dans l'interface afin de préserver son historique.
9. Les dates saisies pour les mouvements et les dépenses sont contrôlées côté interface : format et existence réelle de la date calendaire.
10. Configuration Firebase Emulator et tests automatisés via GitHub Actions. Le workflow vérifie aussi la syntaxe du module JavaScript intégré à `index.html` avant de lancer les tests Firestore.

## Tests automatisés

Le jeu de tests contient maintenant 18 scénarios : accès non authentifié et e-mail non vérifié, isolation inter-entreprises, permissions patron/vendeur, création de mouvements, produits et dépenses, lots atomiques, invitations valides/expirées, dates au mauvais format et interdiction pour un vendeur de modifier/supprimer des produits ou mouvements.

**État de validation :** le dernier résultat confirmé avant les quatre nouveaux tests était de 13 tests réussis. Les cinq nouveaux tests ont été ajoutés sur la branche, mais leur exécution CI sur le dernier commit n'est pas encore confirmée. Ne pas présenter les 17 tests comme réussis tant qu'un nouveau passage GitHub Actions ne l'a pas confirmé.

## Risques encore ouverts

### 1. Prévention des ventes dépassant le stock — bloquant avant exploitation fiable

Le stock est calculé en additionnant les mouvements côté navigateur. Deux vendeurs peuvent donc lire le même stock disponible et enregistrer des sorties concurrentes qui le rendent négatif. Le batch rend chaque panier atomique, mais ne protège pas contre cette concurrence.

Une solution robuste nécessite une écriture transactionnelle sur une quantité de stock centralisée et des règles qui imposent la cohérence entre cette quantité et les mouvements, ou un backend de confiance. La refonte doit être testée avec des opérations concurrentes avant publication. Ne pas activer de facturation ni déployer de Cloud Functions sans accord explicite.

### 2. Archivage des produits

L'interface refuse maintenant de supprimer un produit qui a un historique. Il n'existe pas encore de fonction d'archivage. Un patron peut toujours supprimer un produit sans mouvement. Les règles Firestore ne savent pas vérifier simplement l'absence de tous les mouvements associés au moment d'une suppression.

### 3. Configuration Firebase de production

Les règles n'ont pas été déployées. App Check, les domaines autorisés, le fournisseur reCAPTCHA et l'application effective de l'enforcement n'ont pas été vérifiés dans le projet réel.

### 4. Validation calendaire côté serveur

Les règles Firestore vérifient le format `YYYY-MM-DD`, tandis que le contrôle de date calendaire est effectué dans l'interface. Une écriture directe via un client modifié pourrait donc encore transmettre une date impossible.

## Actions requises avant mise en production

1. Terminer et tester la protection transactionnelle du stock.
2. Confirmer l'exécution réussie des 17 tests sur le dernier commit.
3. Prévoir une stratégie d'archivage et de conservation des mouvements.
4. Vérifier la configuration App Check et les règles dans le projet Firebase réel avec des comptes de test.
5. Faire une revue finale, puis demander une autorisation explicite avant tout déploiement des règles ou modification de la production.

## Conclusion

La branche contient des améliorations de sécurité et de fiabilité, mais Compta-Pro n'est pas encore prêt pour une mise en production sécurisée. Le contrôle concurrent du stock et la validation serveur des dates restent des limites importantes.
