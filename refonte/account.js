(() => {
  const $ = (selector) => document.querySelector(selector);
  const message = $("#account-message");
  const showMessage = (text, isError = false) => {
    message.textContent = text;
    message.classList.toggle("error", isError);
  };
  const setTab = (tab) => {
    const login = tab === "login";
    $("#login-tab").setAttribute("aria-selected", String(login));
    $("#register-tab").setAttribute("aria-selected", String(!login));
    $("#login-form").hidden = !login;
    $("#register-form").hidden = login;
    showMessage("");
  };
  $("#login-tab").addEventListener("click", () => setTab("login"));
  $("#register-tab").addEventListener("click", () => setTab("register"));

  $("#reset-password").addEventListener("click", async () => {
    const email = $("#login-email").value.trim();
    if (!email) {
      showMessage("Saisissez d’abord votre adresse e-mail pour recevoir le lien de réinitialisation.", true);
      $("#login-email").focus();
      return;
    }
    showMessage("Envoi du lien de réinitialisation…");
    try {
      await auth.sendPasswordResetEmail(email);
      showMessage("Si cette adresse correspond à un compte, un e-mail de réinitialisation vient d’être envoyé. Vérifiez aussi vos courriers indésirables.");
    } catch (error) {
      const code = error && error.code;
      showMessage(code === "auth/invalid-email"
        ? "L’adresse e-mail n’est pas valide."
        : "Impossible d’envoyer le lien pour le moment. Réessayez plus tard.", true);
    }
  });

  $("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage("Connexion en cours…");
    try {
      await auth.signInWithEmailAndPassword($("#login-email").value.trim(), $("#login-password").value);
    } catch (error) {
      showMessage(error.message || "Connexion impossible. Vérifiez vos identifiants.", true);
    }
  });

  $("#register-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = $("#register-name").value.trim();
    const email = $("#register-email").value.trim();
    const password = $("#register-password").value;
    if (!name) return showMessage("Veuillez saisir votre nom.", true);
    showMessage("Création du compte en cours…");
    try {
      const credential = await auth.createUserWithEmailAndPassword(email, password);
      await db.collection("users").doc(credential.user.uid).set({
        displayName: name,
        email,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        rewards: 0,
        promoHistory: [],
        isActive: true
      });
    } catch (error) {
      showMessage(error.message || "La création du compte a échoué.", true);
    }
  });

  $("#profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user) return showMessage("Reconnectez-vous pour modifier votre profil.", true);
    const displayName = $("#profile-name").value.trim();
    const phone = $("#profile-phone").value.trim();
    if (!displayName) return showMessage("Veuillez saisir votre nom.", true);
    showMessage("Mise à jour du profil…");
    try {
      await user.updateProfile({ displayName });
      await db.collection("users").doc(user.uid).set({
        displayName,
        email: user.email || "",
        phone,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      $("#account-name").textContent = displayName;
      showMessage("Votre profil a été mis à jour.");
    } catch (error) {
      showMessage("Impossible d’enregistrer le profil. Vérifiez les règles de sécurité du compte et réessayez.", true);
    }
  });

  $("#logout-button").addEventListener("click", async () => {
    try { await auth.signOut(); showMessage("Vous êtes déconnecté."); }
    catch (error) { showMessage(error.message || "Déconnexion impossible.", true); }
  });

  auth.onAuthStateChanged(async (user) => {
    $("#signed-out").hidden = Boolean(user);
    $("#signed-in").hidden = !user;
    if (!user) return;
    $("#account-email").textContent = user.email || "";
    $("#account-name").textContent = user.displayName || (user.email || "Client").split("@")[0];
    try {
      const snapshot = await db.collection("users").doc(user.uid).get();
      const profile = snapshot.exists ? snapshot.data() : null;
      if (profile && profile.displayName) { $("#account-name").textContent = profile.displayName; $("#profile-name").value = profile.displayName; }\n      $("#profile-phone").value = profile && profile.phone ? profile.phone : "";
    } catch (_) {
      showMessage("Compte connecté. Le profil détaillé n'a pas pu être chargé.", true);
    }
  });
  $("#year").textContent = new Date().getFullYear();
})();
