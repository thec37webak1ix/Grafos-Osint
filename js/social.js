window.Grafos = window.Grafos || {};

(function () {
  const COMMON_LIST_DEFS = {
    previous_usernames: {
      label: 'Historial de Usuarios / Alias anteriores',
      placeholderA: '@usuario_anterior',
      placeholderB: 'Fecha o nota (ej: 2024)',
      correlateType: 'alias',
      correlateLabel: 'Usó alias'
    },
    groups: {
      label: 'Grupos / Canales / Servidores',
      placeholderA: 'Nombre o @enlace del grupo',
      placeholderB: 'Estado (Actual / Anterior / Admin)',
      correlateType: 'forum',
      correlateLabel: 'Grupo / Canal'
    },
    linked_accounts: {
      label: 'Cuentas o Perfiles Vinculados',
      placeholderA: '@cuenta o plataforma',
      placeholderB: 'Relación / URL',
      correlateType: 'social_profile',
      correlateLabel: 'Vinculado a'
    }
  };

  const PLATFORMS = {
    social_telegram: {
      name: 'Telegram',
      fields: [
        { key: 'tg_id', label: 'ID Numérico Telegram', placeholder: 'Ej: 5129048211' },
        { key: 'username', label: 'Usuario actual (@)', placeholder: 'Ej: @alias_actual' },
        { key: 'display_name', label: 'Nombre visible', placeholder: 'Nombre y Apellido' },
        { key: 'phone', label: 'Teléfono vinculado', placeholder: 'Ej: +34 600 123 456', correlate: { targetType: 'phone_num', edgeLabel: 'Teléfono Telegram' } },
        { key: 'country', label: 'País / Prefijo', placeholder: 'Ej: España (+34)', correlate: { targetType: 'country', edgeLabel: 'País / Prefijo' } },
        { key: 'entity_kind', label: 'Tipo en Telegram', type: 'select', options: ['Usuario', 'Bot', 'Canal Público', 'Canal Privado', 'Supergrupo', 'Grupo'] },
        { key: 'profile_url', label: 'Enlace directo (t.me)', placeholder: 'https://t.me/...', correlate: { targetType: 'url', edgeLabel: 'Enlace Telegram' } },
        { key: 'last_seen', label: 'Última conexión / Estado', placeholder: 'Recientemente / Hace mucho / Fecha' },
        { key: 'bio', label: 'Biografía / Descripción', type: 'textarea', placeholder: 'Texto de bio, canales mencionados...' }
      ],
      lists: ['previous_usernames', 'groups', 'linked_accounts']
    },

    social_whatsapp: {
      name: 'WhatsApp',
      fields: [
        { key: 'phone', label: 'Número de Teléfono', placeholder: 'Ej: +52 55 1234 5678', correlate: { targetType: 'phone_num', edgeLabel: 'Número WhatsApp' } },
        { key: 'country', label: 'País / Código', placeholder: 'Ej: México (+52)', correlate: { targetType: 'country', edgeLabel: 'País' } },
        { key: 'push_name', label: 'Nombre visible (Push Name)', placeholder: 'Ej: ~Carlos' },
        { key: 'account_type', label: 'Tipo de Cuenta', type: 'select', options: ['Personal', 'WhatsApp Business', 'Canal'] },
        { key: 'about', label: 'Estado / Info (About)', placeholder: 'Texto del estado y fecha' },
        { key: 'business_cat', label: 'Web / Empresa Business', placeholder: 'Categoría o URL', correlate: { targetType: 'website', edgeLabel: 'Web Business' } },
        { key: 'last_seen', label: 'Última vez / Privacidad', placeholder: 'Oculta / Fecha observada' },
        { key: 'bio', label: 'Notas de Foto de Perfil / Info', type: 'textarea', placeholder: 'Descripción de foto, detalles...' }
      ],
      lists: ['groups', 'previous_usernames']
    },

    social_instagram: {
      name: 'Instagram',
      fields: [
        { key: 'ig_id', label: 'Instagram ID numérico', placeholder: 'Ej: 4928172635' },
        { key: 'username', label: 'Usuario actual (@)', placeholder: 'Ej: @usuario_ig' },
        { key: 'full_name', label: 'Nombre completo', placeholder: 'Nombre en perfil' },
        { key: 'account_type', label: 'Tipo de Cuenta', type: 'select', options: ['Personal', 'Creador', 'Empresa'] },
        { key: 'privacy', label: 'Estado', type: 'select', options: ['Pública', 'Privada', 'Verificada', 'Suspendida'] },
        { key: 'email', label: 'Correo público (Business)', placeholder: 'contacto@...', correlate: { targetType: 'email', edgeLabel: 'Email público IG' } },
        { key: 'phone', label: 'Teléfono público', placeholder: '+...', correlate: { targetType: 'phone_num', edgeLabel: 'Teléfono IG' } },
        { key: 'external_url', label: 'Enlace en Bio', placeholder: 'https://...', correlate: { targetType: 'url', edgeLabel: 'Enlace Bio IG' } },
        { key: 'frequent_location', label: 'Ubicaciones frecuentes', placeholder: 'Ciudad / Zona', correlate: { targetType: 'location', edgeLabel: 'Ubicación frecuente' } },
        { key: 'stats', label: 'Seguidores / Seguidos / Posts', placeholder: 'Ej: 1.2k / 340 / 45' },
        { key: 'bio', label: 'Biografía', type: 'textarea', placeholder: 'Texto completo de la bio...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_tiktok: {
      name: 'TikTok',
      fields: [
        { key: 'tt_id', label: 'User ID / SecUid', placeholder: 'Ej: 6891234567890' },
        { key: 'username', label: 'Usuario actual (@)', placeholder: 'Ej: @usuario_tt' },
        { key: 'display_name', label: 'Nombre visible', placeholder: 'Nickname' },
        { key: 'country', label: 'País / Región detectada', placeholder: 'Ej: Colombia', correlate: { targetType: 'country', edgeLabel: 'Región TikTok' } },
        { key: 'language', label: 'Idioma principal', placeholder: 'Español / Inglés...' },
        { key: 'external_url', label: 'Enlace en Bio', placeholder: 'https://...', correlate: { targetType: 'url', edgeLabel: 'Enlace Bio TikTok' } },
        { key: 'stats', label: 'Seguidores / Siguiendo / Likes', placeholder: 'Ej: 15k / 200 / 120k' },
        { key: 'bio', label: 'Biografía y Hashtags', type: 'textarea', placeholder: 'Texto de bio, hashtags recurrentes...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_x: {
      name: 'X / Twitter',
      fields: [
        { key: 'x_id', label: 'X / Twitter ID numérico', placeholder: 'Ej: 14892019283' },
        { key: 'username', label: 'Handle actual (@)', placeholder: 'Ej: @handle' },
        { key: 'display_name', label: 'Nombre visible', placeholder: 'Display name' },
        { key: 'created_at', label: 'Fecha de creación', placeholder: 'Ej: Mayo 2019' },
        { key: 'location', label: 'Ubicación declarada', placeholder: 'Ciudad / País', correlate: { targetType: 'location', edgeLabel: 'Ubicación declarada' } },
        { key: 'external_url', label: 'URL en Perfil', placeholder: 'https://...', correlate: { targetType: 'url', edgeLabel: 'URL perfil X' } },
        { key: 'verified', label: 'Verificación', type: 'select', options: ['No verificado', 'Blue / Premium', 'Organización', 'Gobierno'] },
        { key: 'stats', label: 'Seguidores / Siguiendo / Posts', placeholder: 'Ej: 850 / 410 / 2.3k' },
        { key: 'bio', label: 'Biografía', type: 'textarea', placeholder: 'Texto de la bio...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_facebook: {
      name: 'Facebook',
      fields: [
        { key: 'fb_id', label: 'Facebook ID / Slug', placeholder: 'Ej: 1000089123456' },
        { key: 'full_name', label: 'Nombre completo', placeholder: 'Nombre en Facebook' },
        { key: 'city', label: 'Ciudad actual', placeholder: 'Ciudad / País', correlate: { targetType: 'location', edgeLabel: 'Vive en' } },
        { key: 'hometown', label: 'Ciudad de origen', placeholder: 'Localidad', correlate: { targetType: 'location', edgeLabel: 'Originario de' } },
        { key: 'workplace', label: 'Trabajo / Empresa', placeholder: 'Nombre de empresa', correlate: { targetType: 'organization', edgeLabel: 'Trabaja en' } },
        { key: 'education', label: 'Estudios / Universidad', placeholder: 'Institución' },
        { key: 'email', label: 'Email visible', placeholder: 'correo@...', correlate: { targetType: 'email', edgeLabel: 'Email Facebook' } },
        { key: 'phone', label: 'Teléfono visible', placeholder: '+...', correlate: { targetType: 'phone_num', edgeLabel: 'Teléfono Facebook' } },
        { key: 'profile_url', label: 'URL del Perfil', placeholder: 'https://facebook.com/...', correlate: { targetType: 'url', edgeLabel: 'URL Facebook' } }
      ],
      lists: ['previous_usernames', 'groups', 'linked_accounts']
    },

    social_discord: {
      name: 'Discord',
      fields: [
        { key: 'discord_id', label: 'Snowflake ID', placeholder: 'Ej: 294810293847102938' },
        { key: 'username', label: 'Username actual', placeholder: 'Ej: usuario (o usuario#0000)' },
        { key: 'display_name', label: 'Nombre global / Apodo', placeholder: 'Display name' },
        { key: 'created_at', label: 'Fecha creación (Snowflake)', placeholder: 'YYYY-MM-DD' },
        { key: 'badges', label: 'Insignias (Badges)', placeholder: 'Nitro, HypeSquad, Active Dev...' },
        { key: 'bio', label: 'Sobre mí (About Me)', type: 'textarea', placeholder: 'Texto de bio, links...' }
      ],
      lists: ['previous_usernames', 'groups', 'linked_accounts']
    },

    social_linkedin: {
      name: 'LinkedIn',
      fields: [
        { key: 'full_name', label: 'Nombre completo', placeholder: 'Nombre y apellidos' },
        { key: 'headline', label: 'Titular / Cargo actual', placeholder: 'Ej: Lead Engineer / Director' },
        { key: 'company', label: 'Empresa actual', placeholder: 'Nombre de la empresa', correlate: { targetType: 'organization', edgeLabel: 'Trabaja en' } },
        { key: 'location', label: 'Ubicación / País', placeholder: 'Ciudad, País', correlate: { targetType: 'location', edgeLabel: 'Ubicado en' } },
        { key: 'email', label: 'Email de contacto', placeholder: 'correo@empresa.com', correlate: { targetType: 'email', edgeLabel: 'Email LinkedIn' } },
        { key: 'profile_url', label: 'URL LinkedIn', placeholder: 'https://linkedin.com/in/...', correlate: { targetType: 'url', edgeLabel: 'Perfil LinkedIn' } },
        { key: 'education', label: 'Formación / Universidad', placeholder: 'Títulos e instituciones' },
        { key: 'bio', label: 'Experiencia previa y Resumen', type: 'textarea', placeholder: 'Empresas anteriores, idiomas, certificaciones...' }
      ],
      lists: ['groups', 'linked_accounts']
    },

    social_youtube: {
      name: 'YouTube',
      fields: [
        { key: 'channel_id', label: 'Channel ID (UC...)', placeholder: 'Ej: UCxxxxxxxxxxxxxxxx' },
        { key: 'username', label: 'Handle (@)', placeholder: 'Ej: @canal' },
        { key: 'channel_name', label: 'Nombre del Canal', placeholder: 'Título' },
        { key: 'country', label: 'País del Canal', placeholder: 'Ej: Argentina', correlate: { targetType: 'country', edgeLabel: 'País canal' } },
        { key: 'created_at', label: 'Fecha de unión', placeholder: 'YYYY-MM-DD' },
        { key: 'email', label: 'Email comercial', placeholder: 'prensa@...', correlate: { targetType: 'email', edgeLabel: 'Email YouTube' } },
        { key: 'stats', label: 'Suscriptores / Videos / Vistas', placeholder: 'Ej: 50k / 120 / 2M' },
        { key: 'bio', label: 'Descripción', type: 'textarea', placeholder: 'Info del canal...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_reddit: {
      name: 'Reddit',
      fields: [
        { key: 'reddit_id', label: 'User ID (t2_...)', placeholder: 'Ej: t2_8abc123' },
        { key: 'username', label: 'Usuario (u/...)', placeholder: 'u/nombre' },
        { key: 'cake_day', label: 'Fecha creación (Cake Day)', placeholder: 'YYYY-MM-DD' },
        { key: 'karma', label: 'Karma (Post / Comment)', placeholder: 'Ej: 4500 / 12000' },
        { key: 'bio', label: 'Biografía y Notas', type: 'textarea', placeholder: 'Tonos, horarios de actividad, enlaces...' }
      ],
      lists: ['groups', 'previous_usernames', 'linked_accounts']
    },

    social_github: {
      name: 'GitHub',
      fields: [
        { key: 'gh_id', label: 'GitHub ID numérico', placeholder: 'Ej: 9182736' },
        { key: 'username', label: 'Usuario (@)', placeholder: 'Ej: @devuser' },
        { key: 'full_name', label: 'Nombre', placeholder: 'Nombre completo' },
        { key: 'email', label: 'Email en Perfil / Commits', placeholder: 'dev@...', correlate: { targetType: 'email', edgeLabel: 'Email Git' } },
        { key: 'company', label: 'Empresa / Org', placeholder: '@org', correlate: { targetType: 'organization', edgeLabel: 'Pertenece a' } },
        { key: 'location', label: 'Ubicación', placeholder: 'Ciudad / País', correlate: { targetType: 'location', edgeLabel: 'Ubicación' } },
        { key: 'external_url', label: 'Sitio web / Blog', placeholder: 'https://...', correlate: { targetType: 'url', edgeLabel: 'Web GitHub' } },
        { key: 'pgp_ssh', label: 'Fingerprint GPG / SSH', placeholder: 'Clave pública o huella', correlate: { targetType: 'pgp_key', edgeLabel: 'Clave pública' } },
        { key: 'bio', label: 'Biografía y Repos clave', type: 'textarea', placeholder: 'Repositorios relevantes...' }
      ],
      lists: ['groups', 'previous_usernames', 'linked_accounts']
    },

    social_signal: {
      name: 'Signal',
      fields: [
        { key: 'phone', label: 'Teléfono vinculado', placeholder: '+...', correlate: { targetType: 'phone_num', edgeLabel: 'Número Signal' } },
        { key: 'username', label: 'Username (@usuario.01)', placeholder: '@alias.01' },
        { key: 'country', label: 'País / Prefijo', placeholder: 'País', correlate: { targetType: 'country', edgeLabel: 'País' } },
        { key: 'display_name', label: 'Nombre de perfil', placeholder: 'Nombre visible' },
        { key: 'safety_num', label: 'Número de seguridad / Notas', type: 'textarea', placeholder: 'Safety number, observaciones...' }
      ],
      lists: ['groups', 'previous_usernames']
    },

    social_vk: {
      name: 'VK / VKontakte',
      fields: [
        { key: 'vk_id', label: 'VK ID (id123456)', placeholder: 'id123456789' },
        { key: 'username', label: 'Screen name', placeholder: 'vk.com/...' },
        { key: 'full_name', label: 'Nombre completo', placeholder: 'Nombre y apellido' },
        { key: 'phone', label: 'Teléfono (si conocido)', placeholder: '+...', correlate: { targetType: 'phone_num', edgeLabel: 'Teléfono VK' } },
        { key: 'city', label: 'Ciudad / País', placeholder: 'Ciudad, País', correlate: { targetType: 'location', edgeLabel: 'Ubicación VK' } },
        { key: 'education', label: 'Universidad / Trabajo', placeholder: 'Institución' },
        { key: 'bio', label: 'Estado y Notas', type: 'textarea', placeholder: 'Detalles del perfil...' }
      ],
      lists: ['previous_usernames', 'groups', 'linked_accounts']
    },

    social_snapchat: {
      name: 'Snapchat',
      fields: [
        { key: 'username', label: 'Username Snapchat', placeholder: 'usuario_snap' },
        { key: 'display_name', label: 'Nombre visible', placeholder: 'Display name' },
        { key: 'phone', label: 'Teléfono asociado (si conocido)', placeholder: '+...', correlate: { targetType: 'phone_num', edgeLabel: 'Teléfono Snap' } },
        { key: 'stats', label: 'Snap Score', placeholder: 'Ej: 48,200' },
        { key: 'bio', label: 'Notas / Bitmoji / Snap Map', type: 'textarea', placeholder: 'Ubicaciones en Snap Map, observaciones...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_twitch: {
      name: 'Twitch',
      fields: [
        { key: 'twitch_id', label: 'Twitch User ID', placeholder: 'Ej: 81927364' },
        { key: 'username', label: 'Canal / Login', placeholder: 'canal_twitch' },
        { key: 'country', label: 'Idioma / País', placeholder: 'ES / LATAM', correlate: { targetType: 'country', edgeLabel: 'Región' } },
        { key: 'external_url', label: 'URL Canal', placeholder: 'https://twitch.tv/...', correlate: { targetType: 'url', edgeLabel: 'Canal Twitch' } },
        { key: 'bio', label: 'Paneles / Horarios / Notas', type: 'textarea', placeholder: 'Discord, redes en paneles, moderadores...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_kick: {
      name: 'Kick',
      fields: [
        { key: 'kick_id', label: 'Kick ID / Slug', placeholder: 'slug_canal' },
        { key: 'username', label: 'Usuario (@)', placeholder: '@canal' },
        { key: 'external_url', label: 'URL Canal', placeholder: 'https://kick.com/...', correlate: { targetType: 'url', edgeLabel: 'Canal Kick' } },
        { key: 'bio', label: 'Descripción y Redes', type: 'textarea', placeholder: 'Notas...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_pinterest: {
      name: 'Pinterest',
      fields: [
        { key: 'username', label: 'Usuario', placeholder: '@usuario' },
        { key: 'full_name', label: 'Nombre visible', placeholder: 'Nombre' },
        { key: 'external_url', label: 'Sitio web verificado', placeholder: 'https://...', correlate: { targetType: 'url', edgeLabel: 'Sitio verificado' } },
        { key: 'bio', label: 'Tableros clave y Bio', type: 'textarea', placeholder: 'Temáticas e intereses...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_threads: {
      name: 'Threads',
      fields: [
        { key: 'username', label: 'Usuario (@)', placeholder: '@usuario' },
        { key: 'full_name', label: 'Nombre', placeholder: 'Nombre visible' },
        { key: 'external_url', label: 'Enlace en Bio', placeholder: 'https://...', correlate: { targetType: 'url', edgeLabel: 'Enlace Threads' } },
        { key: 'bio', label: 'Biografía', type: 'textarea', placeholder: 'Vinculado normalmente a Instagram...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_bluesky: {
      name: 'Bluesky',
      fields: [
        { key: 'did', label: 'DID (did:plc:...)', placeholder: 'did:plc:...' },
        { key: 'username', label: 'Handle', placeholder: '@usuario.bsky.social' },
        { key: 'pds', label: 'Servidor PDS / Dominio', placeholder: 'bsky.social o dominio propio', correlate: { targetType: 'domain', edgeLabel: 'Dominio / PDS' } },
        { key: 'display_name', label: 'Nombre visible', placeholder: 'Nombre' },
        { key: 'bio', label: 'Biografía', type: 'textarea', placeholder: 'Texto de bio...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_mastodon: {
      name: 'Mastodon',
      fields: [
        { key: 'username', label: 'Handle completo', placeholder: '@usuario@mastodon.social' },
        { key: 'instance', label: 'Instancia / Dominio', placeholder: 'mastodon.social', correlate: { targetType: 'domain', edgeLabel: 'Instancia Mastodon' } },
        { key: 'display_name', label: 'Nombre visible', placeholder: 'Nombre' },
        { key: 'external_url', label: 'Enlaces verificados (rel=me)', placeholder: 'https://...', correlate: { targetType: 'url', edgeLabel: 'Enlace verificado' } },
        { key: 'bio', label: 'Biografía', type: 'textarea', placeholder: 'Texto de perfil...' }
      ],
      lists: ['previous_usernames', 'linked_accounts']
    },

    social_profile: {
      name: 'Perfil Social (Otro)',
      fields: [
        { key: 'platform_custom', label: 'Nombre de Plataforma', placeholder: 'Ej: Foro, Steam, OnlyFans, Roblox...' },
        { key: 'user_id', label: 'ID de Usuario', placeholder: 'ID único' },
        { key: 'username', label: 'Usuario / Handle', placeholder: '@usuario' },
        { key: 'display_name', label: 'Nombre visible', placeholder: 'Nombre' },
        { key: 'email', label: 'Correo asociado', placeholder: 'correo@...', correlate: { targetType: 'email', edgeLabel: 'Email asociado' } },
        { key: 'phone', label: 'Teléfono asociado', placeholder: '+...', correlate: { targetType: 'phone_num', edgeLabel: 'Teléfono asociado' } },
        { key: 'country', label: 'País / Ubicación', placeholder: 'País / Ciudad', correlate: { targetType: 'country', edgeLabel: 'País' } },
        { key: 'external_url', label: 'URL del Perfil', placeholder: 'https://...', correlate: { targetType: 'url', edgeLabel: 'URL perfil' } },
        { key: 'bio', label: 'Biografía / Notas', type: 'textarea', placeholder: 'Detalles del perfil...' }
      ],
      lists: ['previous_usernames', 'groups', 'linked_accounts']
    }
  };

  function isSocialType(typeId) {
    return Boolean(PLATFORMS[typeId]);
  }

  function getPlatformSchema(typeId) {
    return PLATFORMS[typeId] || PLATFORMS.social_profile;
  }

  function ensureSocialData(node) {
    if (!node.socialData || typeof node.socialData !== 'object' || Array.isArray(node.socialData)) {
      node.socialData = {
        fields: {},
        lists: {
          previous_usernames: [],
          groups: [],
          linked_accounts: []
        }
      };
    }
    if (!node.socialData.fields || typeof node.socialData.fields !== 'object' || Array.isArray(node.socialData.fields)) {
      node.socialData.fields = {};
    }
    if (!node.socialData.lists || typeof node.socialData.lists !== 'object' || Array.isArray(node.socialData.lists)) {
      node.socialData.lists = {};
    }
    ['previous_usernames', 'groups', 'linked_accounts'].forEach(k => {
      if (!Array.isArray(node.socialData.lists[k])) node.socialData.lists[k] = [];
    });
    return node.socialData;
  }

  function getSearchableSocialText(node) {
    if (!node.socialData) return '';
    const fVals = Object.values(node.socialData.fields || {}).join(' ');
    const lVals = Object.values(node.socialData.lists || {})
      .flat()
      .filter(Boolean)
      .map(item => `${item.a || ''} ${item.b || ''}`)
      .join(' ');
    return `${fVals} ${lVals}`;
  }

  // Local offline correlation detector: finds other nodes in the graph sharing identifiers
  function findLocalCorrelations(node, allNodes) {
    const collectFieldTokens = (targetNode, addFn) => {
      if (!targetNode.socialData?.fields) return;
      const schema = PLATFORMS[targetNode.type];
      const skipKeys = new Set(
        (schema?.fields || [])
          .filter(f => f.type === 'select' || f.type === 'textarea')
          .map(f => f.key)
      );
      Object.entries(targetNode.socialData.fields).forEach(([k, v]) => {
        if (!skipKeys.has(k)) addFn(v);
      });
    };

    const tokens = new Set();
    const addTok = (val) => {
      const s = String(val || '').trim().toLowerCase().replace(/^@/, '');
      if (s.length >= 3) tokens.add(s);
    };
    addTok(node.label);
    addTok(node.subtitle);
    if (node.cryptoData?.address) addTok(node.cryptoData.address);
    if (node.socialData) {
      collectFieldTokens(node, addTok);
      Object.values(node.socialData.lists || {}).flat().forEach(it => { if (it) addTok(it.a); });
    }

    if (tokens.size === 0) return [];
    const matches = [];

    allNodes.forEach(other => {
      if (other.id === node.id) return;
      const otherTokens = new Set();
      const addO = (val) => {
        const s = String(val || '').trim().toLowerCase().replace(/^@/, '');
        if (s.length >= 3) otherTokens.add(s);
      };
      addO(other.label);
      addO(other.subtitle);
      if (other.cryptoData?.address) addO(other.cryptoData.address);
      (other.properties || []).forEach(p => addO(p.value));
      if (other.socialData) {
        collectFieldTokens(other, addO);
        Object.values(other.socialData.lists || {}).flat().forEach(it => { if (it) addO(it.a); });
      }

      const shared = [];
      tokens.forEach(t => {
        if (otherTokens.has(t)) shared.push(t);
      });
      if (shared.length > 0) {
        matches.push({ node: other, shared });
      }
    });

    return matches;
  }

  window.Grafos.Social = {
    PLATFORMS,
    COMMON_LIST_DEFS,
    isSocialType,
    getPlatformSchema,
    ensureSocialData,
    getSearchableSocialText,
    findLocalCorrelations
  };
})();
