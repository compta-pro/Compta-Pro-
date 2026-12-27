const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} = require('@firebase/rules-unit-testing');
const { doc, getDoc, getDocs, setDoc, collection, query, where, writeBatch } = require('firebase/firestore');

const PROJECT = 'demo-compta-pro';
const BIZ_A = 'aaaaaaaaaaaaaaaa';
const BIZ_B = 'bbbbbbbbbbbbbbbb';
let env;

async function seed() {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'biz', BIZ_A), { name: 'Boutique A', owner: 'ownerA', ts: 1 });
    await setDoc(doc(db, 'biz', BIZ_B), { name: 'Boutique B', owner: 'ownerB', ts: 1 });
    await setDoc(doc(db, 'users', 'ownerA'), {
      name: 'Patron A', email: 'ownerA@example.test', role: 'patron', bizId: BIZ_A, cgu: 'test'
    });
    await setDoc(doc(db, 'users', 'sellerA'), {
      name: 'Vendeur A', email: 'sellerA@example.test', role: 'vendeur', bizId: BIZ_A, cgu: 'test'
    });
    await setDoc(doc(db, 'users', 'ownerB'), {
      name: 'Patron B', email: 'ownerB@example.test', role: 'patron', bizId: BIZ_B, cgu: 'test'
    });
    await setDoc(doc(db, 'biz', BIZ_A, 'products', 'prodA'), {
      id: 'prodA', name: 'Produit test', buy: 100, sell: 150, alert: 5, ts: 1
    });
  });
}

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') }
  });
});

test.beforeEach(async () => {
  await env.clearFirestore();
  await seed();
});

test.after(async () => {
  if (env) await env.cleanup();
});

test('un visiteur non connecté ne lit pas les produits', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, 'biz', BIZ_A, 'products', 'prodA')));
});

test('un compte dont l’e-mail n’est pas vérifié ne lit pas les produits', async () => {
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: false
  }).firestore();
  await assertFails(getDoc(doc(db, 'biz', BIZ_A, 'products', 'prodA')));
});

test('un vendeur lit son profil mais ne lit pas la liste de l’équipe', async () => {
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: true
  }).firestore();
  await assertSucceeds(getDoc(doc(db, 'users', 'sellerA')));
  await assertFails(getDoc(doc(db, 'users', 'ownerA')));
  await assertFails(getDocs(query(collection(db, 'users'), where('bizId', '==', BIZ_A))));
});

test('le patron lit la liste des profils de sa propre entreprise', async () => {
  const db = env.authenticatedContext('ownerA', {
    email: 'ownerA@example.test',
    email_verified: true
  }).firestore();
  const result = await assertSucceeds(
    getDocs(query(collection(db, 'users'), where('bizId', '==', BIZ_A)))
  );
  assert.equal(result.size, 2);
});

test('un vendeur ne lit pas les données d’une autre entreprise', async () => {
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: true
  }).firestore();
  await assertFails(getDoc(doc(db, 'biz', BIZ_B, 'products', 'prodA')));
});

test('un vendeur peut créer un mouvement valide mais pas un produit', async () => {
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: true
  }).firestore();
  await assertSucceeds(setDoc(doc(db, 'biz', BIZ_A, 'moves', 'moveA'), {
    p: 'prodA', k: 'out', q: 1, bp: 100, sp: 150,
    d: '2026-12-27', n: 'Vente test', ts: Date.now()
  }));
  await assertFails(setDoc(doc(db, 'biz', BIZ_A, 'products', 'prodB'), {
    id: 'prodB', name: 'Produit interdit', buy: 10, sell: 20, alert: 1, ts: Date.now()
  }));
});

test('le patron peut créer un produit et son stock initial dans un seul batch', async () => {
  const db = env.authenticatedContext('ownerA', {
    email: 'ownerA@example.test',
    email_verified: true
  }).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, 'biz', BIZ_A, 'products', 'newProd'), {
    id: 'newProd', name: 'Nouveau produit', buy: 50, sell: 80, alert: 2, ts: Date.now()
  });
  batch.set(doc(db, 'biz', BIZ_A, 'moves', 'openingMove'), {
    p: 'newProd', k: 'in', q: 5, bp: 50, d: '2026-12-27', n: 'Stock initial', ts: Date.now()
  });
  await assertSucceeds(batch.commit());
});

test('un vendeur peut enregistrer plusieurs lignes de vente dans un batch', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const admin = context.firestore();
    for (let i = 0; i < 12; i++) {
      const id = 'multi' + i;
      await setDoc(doc(admin, 'biz', BIZ_A, 'products', id), {
        id, name: 'Produit ' + i, buy: 10, sell: 20, alert: 1, ts: Date.now()
      });
    }
  });
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: true
  }).firestore();
  const batch = writeBatch(db);
  for (let i = 0; i < 12; i++) {
    batch.set(doc(db, 'biz', BIZ_A, 'moves', 'multiSale' + i), {
      p: 'multi' + i, k: 'out', q: 1, bp: 10, sp: 20,
      d: '2026-12-27', n: 'Vente panier', ts: Date.now()
    });
  }
  await assertSucceeds(batch.commit());
});

test('un mouvement qui référence un produit inexistant est refusé', async () => {
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: true
  }).firestore();
  await assertFails(setDoc(doc(db, 'biz', BIZ_A, 'moves', 'badMove'), {
    p: 'unknown', k: 'in', q: 1, bp: 10, d: '2026-12-27', n: 'Test', ts: Date.now()
  }));
});

test('un patron peut créer son entreprise et son profil dans le même batch', async () => {
  const db = env.authenticatedContext('newOwner', {
    email: 'newOwner@example.test',
    email_verified: true
  }).firestore();
  const newBiz = 'cccccccccccccccc';
  const batch = writeBatch(db);
  batch.set(doc(db, 'biz', newBiz), {
    name: 'Nouvelle boutique', owner: 'newOwner', ts: Date.now()
  });
  batch.set(doc(db, 'users', 'newOwner'), {
    name: 'Nouveau patron', email: 'newOwner@example.test', role: 'patron',
    bizId: newBiz, cgu: new Date().toISOString()
  });
  await assertSucceeds(batch.commit());
});

test('le patron peut créer une invitation valable au maximum 48 heures', async () => {
  const db = env.authenticatedContext('ownerA', {
    email: 'ownerA@example.test',
    email_verified: true
  }).firestore();
  await assertSucceeds(setDoc(doc(db, 'invites', 'a1b2c3d4e5f6'), {
    bizId: BIZ_A, exp: Date.now() + 60 * 60 * 1000, used: false, by: 'ownerA'
  }));
  await assertFails(setDoc(doc(db, 'invites', 'a1b2c3d4e5f7'), {
    bizId: BIZ_A, exp: Date.now() + 49 * 60 * 60 * 1000, used: false, by: 'ownerA'
  }));
});

test('un vendeur rejoint une entreprise avec une invitation à usage unique dans un batch', async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'invites', 'a1b2c3d4e5f6'), {
      bizId: BIZ_A, exp: Date.now() + 60 * 60 * 1000, used: false, by: 'ownerA'
    });
  });
  const db = env.authenticatedContext('newSeller', {
    email: 'newSeller@example.test',
    email_verified: true
  }).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', 'newSeller'), {
    name: 'Nouveau vendeur', email: 'newSeller@example.test', role: 'vendeur',
    bizId: BIZ_A, cgu: new Date().toISOString(), invite: 'a1b2c3d4e5f6'
  });
  batch.update(doc(db, 'invites', 'a1b2c3d4e5f6'), { used: true, usedBy: 'newSeller' });
  await assertSucceeds(batch.commit());
});

test('un vendeur ne lit pas et ne crée pas de dépense', async () => {
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: true
  }).firestore();
  await assertFails(getDocs(collection(db, 'biz', BIZ_A, 'expenses')));
  await assertFails(setDoc(doc(db, 'biz', BIZ_A, 'expenses', 'expenseA'), {
    c: 'Transport', a: 100, d: '2026-12-27', n: '', ts: Date.now()
  }));
});


test('un vendeur ne peut ni modifier ni supprimer un produit', async () => {
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: true
  }).firestore();
  await assertFails(setDoc(doc(db, 'biz', BIZ_A, 'products', 'prodA'), {
    id: 'prodA', name: 'Produit modifié', buy: 100, sell: 150, alert: 5, ts: Date.now()
  }));
  const { deleteDoc } = require('firebase/firestore');
  await assertFails(deleteDoc(doc(db, 'biz', BIZ_A, 'products', 'prodA')));
});

test('un vendeur ne peut ni modifier ni supprimer un mouvement existant', async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'biz', BIZ_A, 'moves', 'existingMove'), {
      p: 'prodA', k: 'in', q: 5, bp: 100, d: '2026-12-27', n: 'Initial', ts: Date.now()
    });
  });
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: true
  }).firestore();
  await assertFails(setDoc(doc(db, 'biz', BIZ_A, 'moves', 'existingMove'), {
    p: 'prodA', k: 'in', q: 50, bp: 100, d: '2026-12-27', n: 'Manipulation', ts: Date.now()
  }));
  const { deleteDoc } = require('firebase/firestore');
  await assertFails(deleteDoc(doc(db, 'biz', BIZ_A, 'moves', 'existingMove')));
});

test('un mouvement avec une date au mauvais format est refusé', async () => {
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: true
  }).firestore();
  await assertFails(setDoc(doc(db, 'biz', BIZ_A, 'moves', 'badDate'), {
    p: 'prodA', k: 'in', q: 1, bp: 10, d: '27/12/2026', n: 'Test', ts: Date.now()
  }));
});

test('une invitation expirée ne peut pas être consommée', async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'invites', 'a1b2c3d4e5f6'), {
      bizId: BIZ_A, exp: Date.now() - 1000, used: false, by: 'ownerA'
    });
  });
  const db = env.authenticatedContext('newSeller', {
    email: 'newSeller@example.test',
    email_verified: true
  }).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', 'newSeller'), {
    name: 'Nouveau vendeur', email: 'newSeller@example.test', role: 'vendeur',
    bizId: BIZ_A, cgu: new Date().toISOString(), invite: 'a1b2c3d4e5f6'
  });
  batch.update(doc(db, 'invites', 'a1b2c3d4e5f6'), { used: true, usedBy: 'newSeller' });
  await assertFails(batch.commit());
});


test('un paiement partiel supérieur au montant du mouvement est refusé', async () => {
  const db = env.authenticatedContext('sellerA', {
    email: 'sellerA@example.test',
    email_verified: true
  }).firestore();
  await assertFails(setDoc(doc(db, 'biz', BIZ_A, 'moves', 'overpaid'), {
    p: 'prodA', k: 'out', q: 1, bp: 100, sp: 150, pd: 151,
    d: '2026-12-27', n: 'Montant incohérent', ts: Date.now()
  }));
});


test('les prix et seuils hors limites sont refusés', async () => {
  const db = env.authenticatedContext('ownerA', {
    email: 'ownerA@example.test',
    email_verified: true
  }).firestore();
  await assertFails(setDoc(doc(db, 'biz', BIZ_A, 'products', 'tooExpensive'), {
    id: 'tooExpensive', name: 'Prix excessif', buy: 1000000000001,
    sell: 150, alert: 5, ts: Date.now()
  }));
  await assertFails(setDoc(doc(db, 'biz', BIZ_A, 'products', 'badAlert'), {
    id: 'badAlert', name: 'Seuil excessif', buy: 100, sell: 150,
    alert: 1000001, ts: Date.now()
  }));
});
