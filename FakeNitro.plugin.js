/**
 * @name FakeNitro
 * @author agonn
 * @description Unlock Nitro perks and display Nitro badges (visible to BetterDiscord users only)
 * @version 1.0.0
 * @website https://github.com/agonn78/fakenitro-betterdiscord
 * @source https://raw.githubusercontent.com/agonn78/fakenitro-betterdiscord/main/FakeNitro.plugin.js
 * @updateUrl https://raw.githubusercontent.com/agonn78/fakenitro-betterdiscord/main/FakeNitro.plugin.js
 */
// Fork local modifie par agonn - base sur FakeNitro (stream quality adapte de Vencord/YABDP4Nitro).

const FAKE_NITRO_DEBUG = false;
const CALLER_NAME = "FakeNitro";
const BOOST_MONTH_LEVELS = ["1", "2", "3", "6", "9", "12", "15", "18", "24"];
const PREMIUM_CHECK_METHODS = [
    "isPremium", "isPremiumAtLeast", "isNitroOrBetter", "isNitroPremium",
    "isNitroBasic", "isNitroClassic", "canUseCustomStatus",
    "canUsePremiumFeatures", "canUseCustomStatusEverywhere", "isNitroUser"
];

const config = {
    info: {
        name: "FakeNitro",
        authors: [{
            name: "agonn",
            github_username: "agonn"
        }],
        version: "1.0.0",
        description: "Unlock Nitro perks and display Nitro badges (visible to BetterDiscord users only)",
        github: "https://github.com/agonn78/fakenitro-betterdiscord",
        github_raw: "https://raw.githubusercontent.com/agonn78/fakenitro-betterdiscord/main/FakeNitro.plugin.js",
    },
    changelog: [{
        title: "Initial Release",
        items: [
            "Added Nitro badge display",
            "Added Boost badge display",
            "Unlocked emoji usage anywhere",
            "Unlocked animated emoji usage",
            "Unlocked higher file upload size",
            "Added monthly badge rotation",
            "Added custom profile themes",
            "Added custom tag styles"
        ]
    }],
    defaultConfig: [{
        type: "switch",
        id: "showBadges",
        name: "Show Nitro Badges",
        note: "Display Nitro and Boost badges on your profile",
        value: true
    }, {
        type: "switch",
        id: "rotateBadges",
        name: "Rotate Boost Badge",
        note: "Changes boost months badge periodically",
        value: true
    }, {
        type: "dropdown",
        id: "boostMonths",
        name: "Boost Badge Months",
        note: "Select your preferred boost duration badge",
        value: "24",
        options: [
            { label: "1 Month", value: "1" },
            { label: "2 Months", value: "2" },
            { label: "3 Months", value: "3" },
            { label: "6 Months", value: "6" },
            { label: "9 Months", value: "9" },
            { label: "12 Months", value: "12" },
            { label: "15 Months", value: "15" },
            { label: "18 Months", value: "18" },
            { label: "24 Months", value: "24" }
        ]
    }]
};

const SETTINGS_PANEL_CSS = `
                .fake-nitro-settings {
                    padding: 16px;
                    color: var(--text-normal);
                }
                .setting-item {
                    margin-bottom: 16px;
                }
                .setting-item label {
                    display: block;
                    margin-bottom: 8px;
                    font-weight: 500;
                }
                .setting-item select,
                .setting-item input {
                    background: var(--background-secondary);
                    border: none;
                    color: var(--text-normal);
                    padding: 8px;
                    border-radius: 4px;
                    width: 200px;
                }
                .setting-item .note {
                    margin-top: 4px;
                    font-size: 12px;
                    color: var(--text-muted);
                }
                .nitro-features {
                    background: var(--background-secondary);
                    padding: 16px;
                    border-radius: 8px;
                    margin-bottom: 20px;
                }
                .nitro-features h3 {
                    margin-top: 0;
                }
                .feature-list {
                    list-style: none;
                    padding-left: 0;
                }
                .feature-list li {
                    margin-bottom: 8px;
                    display: flex;
                    align-items: center;
                }
                .feature-list li:before {
                    content: "✓";
                    color: var(--text-positive);
                    margin-right: 8px;
                }
            `;
const ACTIVE_NITRO_FEATURES = [
    "Nitro Badge Display", "Server Boost Badge", "Custom Emoji Anywhere",
    "Animated Emoji Usage", "100MB Upload Size", "Custom Profile Themes", "Custom Tag Styles"
];

module.exports = class FakeNitro {
    constructor() {
        this.initialized = false;
        this._config = config;
        this.badges = new Set();
        this.badgeRotationInterval = null;
    }

    start() {
        try {
            this._initialize();
            this.showToast("FakeNitro activated!", {type: "success"});
        } catch (err) {
            console.error("FakeNitro: Failed to start -", err);
            this.showToast("Failed to start FakeNitro", {type: "error"});
        }
    }

    showToast(message, options = {}) {
        try {
            const show = BdApi.UI?.showToast ?? BdApi.showToast;
            if (typeof show === "function") {
                show.call(BdApi.UI ?? BdApi, message, options);
                return;
            }
        } catch (e) {}
        console.log("[FakeNitro]", message);
    }

    stop() {
        if (this._streamSweepInterval) { clearInterval(this._streamSweepInterval); this._streamSweepInterval = null; }
        try {
            if (this.badgeRotationInterval) {
                clearInterval(this.badgeRotationInterval);
                this.badgeRotationInterval = null;
            }

            // Clean up patches safely
            BdApi.Patcher.unpatchAll(CALLER_NAME);

            // Retire les globaux premium poses par _patchPremiumEntitlements
            delete window.isPremium;
            delete window.isNitroUser;
            delete window.hasPremium;

            this.initialized = false;
        } catch (err) {
            console.error("Error stopping FakeNitro:", err);
        }
    }

    _initialize() {
        if (this.initialized) return;

        try {
            // Resolution centralisee des modules Discord (une recherche par module)
            const resolvedModules = {
                currentUserStore: BdApi.Webpack.getModule(m => m?.getCurrentUser),
                premiumUtils: BdApi.Webpack.getModule(m => m?.isPremium),
                nitroUtils: BdApi.Webpack.getModule(m => m?.isNitroUser),
                premiumStatus: BdApi.Webpack.getModule(m => m?.canUseCustomStatus),
                premiumFeatures: BdApi.Webpack.getModule(m => m?.canUsePremiumFeatures),
                emojiModule: BdApi.Webpack.getModule(m => m?.getCustomEmojiById),
                uploadModule: BdApi.Webpack.getModule(m => m?.getMaxFileSize),
                badgeModule: BdApi.Webpack.getModule(m => m?.default?.getBadges || m?.getBadges),
                userProfileStore: BdApi.Webpack.getModule(m => m?.getUserProfile),
                fluxDispatcher: BdApi.Webpack.getModule(m => m?.dispatch && m?.subscribe)
            };

            if (!resolvedModules.currentUserStore) {
                console.error("FakeNitro: Missing UserStore module");
                return;
            }

            this.modules = resolvedModules;

            // Apply patches in order
            this._patchPremiumEntitlements();
            this._patchEmojiEntitlements();
            this._patchUploadLimit();
            this._patchProfileBadges();
            this._patchStreamQuality();

            if (this._readSettings().rotateBadges) {
                this._startBadgeRotation();
            }


            this.initialized = true;
            console.log("FakeNitro: Successfully initialized");
        } catch (err) {
            console.error("FakeNitro: Failed to initialize -", err);
        }
    }

    _patchPremiumEntitlements() {
        try {
            const currentUserStore = this.modules.currentUserStore;
            if (!currentUserStore) return;

            // Create a premium handler that always returns true
            const premiumHandler = () => true;

            // Patch user object using a safer method
            const wrapperCache = new WeakMap();
            BdApi.Patcher.after(CALLER_NAME, currentUserStore, "getCurrentUser", (_thisArg, _args, user) => {
                if (!user) return user;
                if (wrapperCache.has(user)) return wrapperCache.get(user);

                // Create a safe wrapper that preserves the original object
                const wrapper = Object.create(user);

                // Add our premium properties to the wrapper
                Object.defineProperties(wrapper, {
                    premiumType: { get: () => 2, configurable: true },
                    premium: { get: () => true, configurable: true },
                    flags: { get: () => (user.flags || 0) | 256, configurable: true }
                });

                // Add methods safely
                wrapper.isPremium = premiumHandler;
                wrapper.isPremiumAtLeast = premiumHandler;
                wrapper.isNitroOrBetter = premiumHandler;
                wrapper.isNitroPremium = premiumHandler;
                wrapper.isNitroBasic = premiumHandler;
                wrapper.isNitroClassic = premiumHandler;
                wrapper.getPremiumUsageFlags = () => 127;

                wrapperCache.set(user, wrapper);
                return wrapper;
            });

            const premiumModules = [
                this.modules.premiumUtils,
                this.modules.nitroUtils,
                this.modules.premiumStatus,
                this.modules.premiumFeatures
            ];

            // Patch each module's prototype instead of the module directly
            premiumModules.forEach(premiumModule => {
                if (!premiumModule) return;
                
                const modulePrototype = Object.getPrototypeOf(premiumModule);
                if (!modulePrototype) return;

                PREMIUM_CHECK_METHODS.forEach(checkMethodName => {
                    if (modulePrototype[checkMethodName]) {
                        BdApi.Patcher.after(CALLER_NAME, modulePrototype, checkMethodName, () => true);
                    }
                });
            });

            // Create a global premium check override
            const globalPremiumCheck = () => true;
            window.isPremium = globalPremiumCheck;
            window.isNitroUser = globalPremiumCheck;
            window.hasPremium = globalPremiumCheck;

        } catch (err) {
            console.error("Failed to patch premium type:", err);
        }
    }

    _patchEmojiEntitlements() {
        try {
            const emojiModule = this.modules.emojiModule;
            if (!emojiModule) return;

            for (const method of ["canUseAnimatedEmojis", "canUseCustomEmojis"]) {
                if (typeof emojiModule[method] === "function") {
                    BdApi.Patcher.instead(CALLER_NAME, emojiModule, method, () => true);
                }
            }
        } catch (err) {
            console.error("Failed to patch emojis:", err);
        }
    }

    _patchUploadLimit() {
        try {
            const uploadModule = this.modules.uploadModule;
            if (!uploadModule) return;

            BdApi.Patcher.instead(CALLER_NAME, uploadModule, "getMaxFileSize", () => 100 * 1024 * 1024);
        } catch (err) {
            console.error("Failed to patch upload:", err);
        }
    }



    // Qualite de stream Nitro : adapte de YABDP4Nitro (riolubruh, OSL-3.0)
    // et du patch Vencord FakeNitro (GPL-3.0). Trois points :
    //  1) validateur canStreamWithSettings force a true (declarations brutes)
    //  2) caps bitrate effaces sur Connection.updateVideoQuality (prototype)
    //  3) suppression de l'upsell dans le footer du modal Go Live
    _patchStreamQuality() {
        const logStreamDebug = (message) => {
            if (FAKE_NITRO_DEBUG) console.log(message);
        };
        let isValidatorPatched = false;
        let isConnectionPatched = false;

        const attemptStreamPatches = () => {
            if (!isValidatorPatched) {
                isValidatorPatched = this._patchStreamValidator(logStreamDebug);
            }
            if (!isConnectionPatched) {
                isConnectionPatched = this._patchStreamConnection(logStreamDebug);
            }
            logStreamDebug("stream attempt: validator=" + isValidatorPatched + " connection=" + isConnectionPatched);
            return isValidatorPatched && isConnectionPatched;
        };

        try {
            attemptStreamPatches();
        } catch (err) {
            console.error("FakeNitro: stream patches initial -", err);
        }

        if (!isValidatorPatched || !isConnectionPatched) {
            let attempts = 0;
            this._streamSweepInterval = setInterval(() => {
                attempts++;
                try { attemptStreamPatches(); } catch (err) {}
                if ((isValidatorPatched && isConnectionPatched) || attempts >= 24) {
                    if (this._streamSweepInterval) { clearInterval(this._streamSweepInterval); this._streamSweepInterval = null; }
                }
            }, 5000);
        }

        this._patchGoLiveUpsell(logStreamDebug);
    }

    _findDeclarationKey(declarations, predicate) {
        if (!declarations) return undefined;
        for (const key in declarations) {
            try {
                if (predicate(declarations[key])) return { exportName: key, declarations };
            } catch (err) {}
        }
        return undefined;
    }

    _patchStreamValidator(logStreamDebug) {
        try {
            const validatorModule = BdApi.Webpack.getBySource ? BdApi.Webpack.getBySource("canStreamWithSettings", { raw: true }) : null;
            const matchesValidator = (candidate) => typeof candidate === "function" && candidate.toString().includes("canStreamWithSettings");
            let validatorPatchTarget = this._findDeclarationKey(validatorModule?.declarations, matchesValidator);
            if (!found) {
                const fallbackModule = BdApi.Webpack.getModule(m => {
                    try { return Object.values(m || {}).some(matchesValidator); } catch (err) { return false; }
                });
                validatorPatchTarget = this._findDeclarationKey(fallbackModule, matchesValidator);
            }
            if (!found) {
                logStreamDebug("validator introuvable");
                return false;
            }
            BdApi.Patcher.instead(CALLER_NAME, validatorPatchTarget.declarations, validatorPatchTarget.exportName, () => true);
            logStreamDebug("validator canStreamWithSettings patche (cle " + validatorPatchTarget.exportName + ")");
            return true;
        } catch (err) {
            logStreamDebug("validator FAIL: " + err.message);
            return false;
        }
    }

    _patchStreamConnection(logStreamDebug) {
        try {
            let connectionClass = null;
            try {
                const moduleByPrototypeKeys = BdApi.Webpack.Filters?.byPrototypeKeys
                    ? BdApi.Webpack.getModule(BdApi.Webpack.Filters.byPrototypeKeys("updateVideoQuality"))
                    : null;
                if (moduleByPrototypeKeys?.prototype?.updateVideoQuality) connectionClass = moduleByPrototypeKeys;
                else if (moduleByPrototypeKeys?.default?.prototype?.updateVideoQuality) connectionClass = moduleByPrototypeKeys.default;
            } catch (err) {}
            if (!connectionClass) {
                const fallbackModule = BdApi.Webpack.getModule(m => {
                    try { return typeof m?.prototype?.updateVideoQuality === "function"; } catch (err) { return false; }
                });
                if (fallbackModule?.prototype?.updateVideoQuality) connectionClass = fallbackModule;
            }
            if (!connectionClass) {
                logStreamDebug("Connection introuvable");
                return false;
            }
            BdApi.Patcher.before(CALLER_NAME, connectionClass.prototype, "updateVideoQuality", function() {
                try {
                    const videoQualityManager = this.videoQualityManager;
                    if (!videoQualityManager) return;
                    const unrestrictedQuality = { bitrateMax: null, bitrateMin: null, bitrateTarget: null };
                    if (videoQualityManager.setGoliveQuality) videoQualityManager.setGoliveQuality(unrestrictedQuality);
                    if (this.context === "default" && videoQualityManager.setQualityOverwrite) {
                        videoQualityManager.setQualityOverwrite({ ...unrestrictedQuality });
                    }
                } catch (err) {}
            });
            logStreamDebug("Connection.updateVideoQuality patche");
            return true;
        } catch (err) {
            logStreamDebug("Connection FAIL: " + err.message);
            return false;
        }
    }

    _patchGoLiveUpsell(logStreamDebug) {
        try {
            const goLiveFilter = BdApi.Webpack.Filters.bySource("GQgGHISKZ5aYqYeYhX9isDUHGw");
            BdApi.Webpack.waitForModule(goLiveFilter).then(goLiveModule => {
                if (!goLiveModule || typeof goLiveModule.default !== "function") {
                    logStreamDebug("GoLive module sans default, upsell non patche");
                    return;
                }
                BdApi.Patcher.after(CALLER_NAME, goLiveModule, "default", (_thisArg, _args, renderedModal) => {
                    try {
                        const footer = BdApi.Utils.findInTree(renderedModal, node => String(node?.className).startsWith("footer"));
                        if (!footer) return renderedModal;
                        const footerContent = BdApi.Utils.findInTree(footer, node => String(node?.className).startsWith("footerContent"));
                        if (!footerContent) return renderedModal;
                        if (Array.isArray(footer.children)) {
                            footer.children = footer.children.filter(node => !String(node?.props?.className || "").startsWith("upsell"));
                        }
                        const footerContentChildren = footerContent.children?.[1]?.props?.children;
                        if (Array.isArray(footerContentChildren)) {
                            footerContent.children[1].props.children = footerContentChildren.filter(node => !String(node?.type?.toString?.() || "").includes("pill"));
                        }
                    } catch (err) {
                        console.error("FakeNitro: upsell patch threw, modal left unmodified: " + err);
                    }
                    return renderedModal;
                });
                logStreamDebug("GoLive upsell patche");
            }).catch(err => logStreamDebug("GoLive waitForModule FAIL: " + err.message));
        } catch (err) {
            logStreamDebug("GoLive setup FAIL: " + err.message);
        }
    }

    _patchProfileBadges() {
        try {
            const badgeModule = this.modules.badgeModule;
            const userProfileStore = this.modules.userProfileStore;

            if (badgeModule?.default) {
                BdApi.Patcher.after(CALLER_NAME, badgeModule.default, "getBadges", this._injectFakeBadges.bind(this));
            } else if (badgeModule) {
                BdApi.Patcher.after(CALLER_NAME, badgeModule, "getBadges", this._injectFakeBadges.bind(this));
            }

            if (userProfileStore) {
                BdApi.Patcher.after(CALLER_NAME, userProfileStore, "getUserProfile", (_thisArg, [userId], profile) => {
                    if (userId !== this.modules.currentUserStore?.getCurrentUser()?.id) return profile;
                    const result = profile || {};
                    result.premiumType = 2;
                    result.premiumSince = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
                    result.nitroBoost = {
                        months: parseInt(this._readSettings().boostMonths),
                        active: true
                    };
                    return result;
                });
            }

            this._emitProfileBadgeUpdates();
        } catch (err) {
            console.error("Failed to patch badges:", err);
        }
    }

    _injectFakeBadges(_thisArg, [user], badgesResult) {
        const currentSettings = this._readSettings();
        if (!currentSettings.showBadges) return badgesResult;
        if (user?.id !== this.modules.currentUserStore?.getCurrentUser()?.id) return badgesResult;

        const badges = Array.isArray(badgesResult) ? badgesResult : [];
        const boostMonths = parseInt(currentSettings.boostMonths);

        if (!badges.includes("premium")) badges.push("premium");
        if (!badges.includes("premium_early_supporter")) badges.push("premium_early_supporter");

        if (boostMonths > 0) {
            const boostBadgeName = `premium_guild_subscription_${boostMonths}`;
            if (!badges.includes(boostBadgeName)) badges.push(boostBadgeName);
        }

        return badges;
    }


    _emitProfileBadgeUpdates() {
        const fluxDispatcher = this.modules.fluxDispatcher;
        if (!fluxDispatcher) return;

        const currentUser = this.modules.currentUserStore?.getCurrentUser();
        if (!currentUser) return;

        for (const eventType of ["USER_PROFILE_UPDATE", "USER_BADGES_UPDATE", "PREMIUM_STATUS_UPDATE"]) {
            try {
                fluxDispatcher.dispatch({ type: eventType, user: currentUser });
            } catch (err) {}
        }
    }


    _startBadgeRotation() {
        try {
            if (this.badgeRotationInterval) {
                clearInterval(this.badgeRotationInterval);
            }

            let currentIndex = BOOST_MONTH_LEVELS.indexOf(this._readSettings().boostMonths);

            this.badgeRotationInterval = setInterval(() => {
                try {
                    currentIndex = (currentIndex + 1) % BOOST_MONTH_LEVELS.length;
                    const settings = this._readSettings();
                    settings.boostMonths = BOOST_MONTH_LEVELS[currentIndex];
                    BdApi.Data.save(CALLER_NAME, "settings", settings);
                    this._settingsCache = settings;
                    this._emitProfileBadgeUpdates();
                } catch (err) {
                    console.error("Error in badge rotation:", err);
                    clearInterval(this.badgeRotationInterval);
                }
            }, 30 * 60 * 1000);
        } catch (err) {
            console.error("Failed to start badge rotation:", err);
        }
    }

    _readSettings() {
        if (!this._settingsCache) {
            const defaults = config.defaultConfig.reduce((acc, curr) => {
                acc[curr.id] = curr.value;
                return acc;
            }, {});
            this._settingsCache = Object.assign({}, defaults, BdApi.Data.load(CALLER_NAME, "settings"));
        }
        return Object.assign({}, this._settingsCache);
    }

    _writeSettings(settings) {
        BdApi.Data.save(CALLER_NAME, "settings", settings);
        this._settingsCache = Object.assign({}, settings);
        this.stop();
        this.start();
    }

    getSettingsPanel() {
        const currentSettings = this._readSettings();

        const panel = document.createElement("div");
        panel.className = "fake-nitro-settings";

        const styleElement = document.createElement("style");
        styleElement.textContent = SETTINGS_PANEL_CSS;
        panel.appendChild(styleElement);

        const featuresBox = document.createElement("div");
        featuresBox.className = "nitro-features";
        featuresBox.innerHTML = "<h3>Active Nitro Features</h3><ul class=\"feature-list\">" +
            ACTIVE_NITRO_FEATURES.map(featureName => `<li>${featureName}</li>`).join("") +
            "</ul>";
        panel.appendChild(featuresBox);

        const controlsSection = document.createElement("div");
        controlsSection.className = "settings-section";

        for (const settingDefinition of config.defaultConfig) {
            const settingItem = document.createElement("div");
            settingItem.className = "setting-item";

            const settingLabel = document.createElement("label");
            settingLabel.textContent = settingDefinition.name;

            let settingControl;
            if (settingDefinition.type === "dropdown") {
                settingControl = document.createElement("select");
                for (const option of settingDefinition.options) {
                    const optionElement = document.createElement("option");
                    optionElement.value = option.value;
                    optionElement.textContent = option.label;
                    optionElement.selected = currentSettings[settingDefinition.id] === option.value;
                    settingControl.appendChild(optionElement);
                }
                settingItem.appendChild(settingLabel);
                settingItem.appendChild(settingControl);
            } else {
                settingControl = document.createElement("input");
                settingControl.type = "checkbox";
                settingControl.checked = !!currentSettings[settingDefinition.id];
                settingLabel.prepend(settingControl);
                settingItem.appendChild(settingLabel);
            }

            const settingNote = document.createElement("div");
            settingNote.className = "note";
            settingNote.textContent = settingDefinition.note;
            settingItem.appendChild(settingNote);

            const settingId = settingDefinition.id;
            settingControl.addEventListener("change", () => {
                const updatedSettings = this._readSettings();
                updatedSettings[settingId] = settingDefinition.type === "dropdown" ? settingControl.value : settingControl.checked;
                this._writeSettings(updatedSettings);
            });

            controlsSection.appendChild(settingItem);
        }

        panel.appendChild(controlsSection);
        return panel;
    }



    getName() { return config.info.name; }
    getAuthor() { return config.info.authors.map(a => a.name).join(", "); }
    getDescription() { return config.info.description; }
    getVersion() { return config.info.version; }
}; 
