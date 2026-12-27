window.Grafos = window.Grafos || {};

(function () {
  const CATEGORIES = [
    { id: 'people', name: 'Personas e Identidades', color: '#38bdf8' },
    { id: 'orgs', name: 'Organizaciones y Lugares', color: '#f59e0b' },
    { id: 'infra', name: 'Infraestructura y Red', color: '#10b981' },
    { id: 'social', name: 'Perfiles y Redes Sociales', color: '#ec4899' },
    { id: 'web', name: 'Web y Servicios', color: '#818cf8' },
    { id: 'devices', name: 'Dispositivos y Hardware', color: '#94a3b8' },
    { id: 'comms', name: 'Comunicaciones y Archivos', color: '#fb7185' },
    { id: 'finance', name: 'Finanzas y Cripto', color: '#eab308' },
    { id: 'threats', name: 'Amenazas y Seguridad', color: '#ef4444' },
    { id: 'transport', name: 'Vehículos y Transporte', color: '#2dd4bf' },
    { id: 'evidence', name: 'Evidencia y Marcadores', color: '#c084fc' }
  ];

  // Each icon defines svgInner (viewBox 0 0 24 24)
  const ENTITY_TYPES = [
    // Personas e Identidades
    { id: 'person', category: 'people', label: 'Persona', keywords: 'persona individuo sujeto humano', svg: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5c0-3.8 3.1-6.5 7-6.5s7 2.7 7 6.5"/>' },
    { id: 'alias', category: 'people', label: 'Alias / Nick', keywords: 'alias nick mascara anonimo seudonimo', svg: '<path d="M3 10c2.5-3 6-4 9-4s6.5 1 9 4l-2 6c-1.5 2-4 3-7 3s-5.5-1-7-3l-2-6z"/><circle cx="8.5" cy="11.5" r="1.3"/><circle cx="15.5" cy="11.5" r="1.3"/>' },
    { id: 'suspect', category: 'people', label: 'Sospechoso / Objetivo', keywords: 'sospechoso objetivo target mira', svg: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/>' },
    { id: 'user_account', category: 'people', label: 'Usuario / Cuenta', keywords: 'usuario cuenta login perfil', svg: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9.5" r="2.8"/><path d="M7.2 18.2c1.1-2.2 2.9-3.2 4.8-3.2s3.7 1 4.8 3.2"/>' },
    { id: 'admin', category: 'people', label: 'Administrador / VIP', keywords: 'admin privilegio corona root', svg: '<path d="M3 18h18l-1.5-9-4.5 4-3-6-3 6-4.5-4L3 18z"/><line x1="4" y1="20.5" x2="20" y2="20.5"/>' },
    { id: 'group_people', category: 'people', label: 'Grupo de Personas', keywords: 'equipo grupo celula banda', svg: '<circle cx="9" cy="8" r="2.8"/><path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><circle cx="16.5" cy="9" r="2.2"/><path d="M16 14.5c2.5.3 4.5 2 4.5 4.5"/>' },
    { id: 'id_card', category: 'people', label: 'Documento ID / DNI', keywords: 'dni pasaporte identificacion credencial', svg: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="11" r="2"/><path d="M6 16c.6-1.4 1.6-2 2.5-2s1.9.6 2.5 2"/><line x1="13.5" y1="10" x2="18.5" y2="10"/><line x1="13.5" y1="14" x2="17.5" y2="14"/>' },
    { id: 'fingerprint', category: 'people', label: 'Biometría / Huella', keywords: 'huella biometria rastro', svg: '<path d="M12 3a7 7 0 0 0-7 7v2"/><path d="M12 3a7 7 0 0 1 7 7v4"/><path d="M8 18v-6a4 4 0 0 1 8 0v3"/><path d="M12 12v7"/><path d="M16 18.5c0 1.2-.8 2-2 2"/>' },

    // Organizaciones y Lugares
    { id: 'organization', category: 'orgs', label: 'Empresa / Org', keywords: 'empresa organizacion corporacion oficina', svg: '<rect x="4" y="4" width="10" height="16" rx="1"/><path d="M14 10h6v10h-6"/><line x1="7" y1="8" x2="11" y2="8"/><line x1="7" y1="12" x2="11" y2="12"/><line x1="7" y1="16" x2="11" y2="16"/><line x1="16.5" y1="13.5" x2="18" y2="13.5"/><line x1="16.5" y1="16.5" x2="18" y2="16.5"/>' },
    { id: 'government', category: 'orgs', label: 'Gobierno / Agencia', keywords: 'gobierno institucion estado juzgado', svg: '<path d="M3 10h18L12 4 3 10z"/><line x1="6" y1="10" x2="6" y2="18"/><line x1="10" y1="10" x2="10" y2="18"/><line x1="14" y1="10" x2="14" y2="18"/><line x1="18" y1="10" x2="18" y2="18"/><line x1="3" y1="19" x2="21" y2="19"/>' },
    { id: 'location', category: 'orgs', label: 'Ubicación / GPS', keywords: 'ubicacion gps pin mapa coordenadas', svg: '<path d="M12 21s-6-5.7-6-10.5a6 6 0 1 1 12 0C18 15.3 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>' },
    { id: 'address', category: 'orgs', label: 'Dirección / Casa', keywords: 'casa direccion domicilio edificio', svg: '<path d="M3 11l9-7 9 7"/><path d="M5 10v9h14v-9"/><rect x="10" y="13.5" width="4" height="5.5"/>' },
    { id: 'country', category: 'orgs', label: 'País / Región', keywords: 'pais globo mundo continente', svg: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><line x1="3.5" y1="9" x2="20.5" y2="9"/><line x1="3.5" y1="15" x2="20.5" y2="15"/>' },
    { id: 'datacenter', category: 'orgs', label: 'Centro de Datos', keywords: 'datacenter instalacion nube', svg: '<rect x="4" y="4" width="16" height="6" rx="1.5"/><rect x="4" y="14" width="16" height="6" rx="1.5"/><circle cx="8" cy="7" r="1"/><circle cx="8" cy="17" r="1"/><line x1="12" y1="7" x2="17" y2="7"/><line x1="12" y1="17" x2="17" y2="17"/>' },

    // Infraestructura y Red
    { id: 'domain', category: 'infra', label: 'Dominio', keywords: 'dominio dns webfqdn', svg: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a13 13 0 0 1 0 18"/><path d="M12 3a13 13 0 0 0 0 18"/>' },
    { id: 'subdomain', category: 'infra', label: 'Subdominio', keywords: 'subdominio host dns', svg: '<circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/><circle cx="17" cy="7" r="3"/><path d="M10 7h4"/><path d="M9.5 9.5l5 5"/>' },
    { id: 'ipv4', category: 'infra', label: 'Dirección IP', keywords: 'ip ipv4 ipv6 direccion red', svg: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="7.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="16.5" cy="12" r="1.2"/>' },
    { id: 'cidr', category: 'infra', label: 'Red / CIDR', keywords: 'cidr subred netblock rango', svg: '<rect x="3" y="4" width="7" height="5" rx="1"/><rect x="14" y="4" width="7" height="5" rx="1"/><rect x="8.5" y="15" width="7" height="5" rx="1"/><path d="M6.5 9v3h11V9"/><path d="M12 12v3"/>' },
    { id: 'asn', category: 'infra', label: 'ASN / Sistema Autónomo', keywords: 'asn isp proveedor bgp', svg: '<polygon points="12 3 20 8 20 16 12 21 4 16 4 8"/><circle cx="12" cy="12" r="2.5"/>' },
    { id: 'server', category: 'infra', label: 'Servidor / Host', keywords: 'servidor host maquina linux windows', svg: '<rect x="5" y="3" width="14" height="18" rx="2"/><line x1="8" y1="7.5" x2="16" y2="7.5"/><line x1="8" y1="11.5" x2="16" y2="11.5"/><circle cx="12" cy="16.5" r="1.2"/>' },
    { id: 'router', category: 'infra', label: 'Router / Switch', keywords: 'router switch gateway', svg: '<circle cx="12" cy="12" r="8"/><path d="M12 4v4m0 8v4M4 12h4m8 0h4"/><polyline points="10 6 12 4 14 6"/><polyline points="10 18 12 20 14 18"/>' },
    { id: 'firewall', category: 'infra', label: 'Firewall / WAF', keywords: 'firewall waf muro proteccion', svg: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><line x1="3" y1="9.5" x2="21" y2="9.5"/><line x1="3" y1="14" x2="21" y2="14"/><line x1="9" y1="5" x2="9" y2="9.5"/><line x1="15" y1="9.5" x2="15" y2="14"/><line x1="9" y1="14" x2="9" y2="19"/>' },
    { id: 'dns_record', category: 'infra', label: 'Registro DNS / MX', keywords: 'dns mx txt cname ns', svg: '<path d="M4 7h16M4 12h10M4 17h13"/><circle cx="18.5" cy="14.5" r="2.5"/>' },
    { id: 'ssl_cert', category: 'infra', label: 'Certificado SSL/TLS', keywords: 'ssl tls certificado https candado', svg: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1.4"/>' },
    { id: 'port', category: 'infra', label: 'Puerto / Servicio', keywords: 'puerto tcp udp servicio ssh http', svg: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 11h8v4H8z"/><line x1="10" y1="11" x2="10" y2="9"/><line x1="14" y1="11" x2="14" y2="9"/>' },
    { id: 'vpn_tor', category: 'infra', label: 'VPN / Proxy / Tor', keywords: 'vpn proxy tor cebolla anonimato tunel', svg: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="2"/>' },
    { id: 'cloud', category: 'infra', label: 'Nube / Cloud', keywords: 'cloud aws azure gcp s3 bucket', svg: '<path d="M6.5 18h11a4 4 0 0 0 .7-7.9A5.5 5.5 0 0 0 7.5 8.5 4 4 0 0 0 6.5 18z"/>' },
    { id: 'wifi', category: 'infra', label: 'Red Wi-Fi / BSSID', keywords: 'wifi ssid bssid inalambrico', svg: '<path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16a5.5 5.5 0 0 1 7 0"/><circle cx="12" cy="19" r="1.2"/><path d="M2 9a14.5 14.5 0 0 1 20 0"/>' },

    // Perfiles y Redes Sociales
    { id: 'social_telegram', category: 'social', brandColor: '#26A5E4', label: 'Telegram', keywords: 'telegram tg t.me canal grupo bot usuario', svg: '<path d="M21 4L3 11.2l5.8 2.2L17 7.5l-6.5 7.2V20l3.3-3.2 4.2 3.2L21 4z"/>' },
    { id: 'social_whatsapp', category: 'social', brandColor: '#25D366', label: 'WhatsApp', keywords: 'whatsapp wa telefono chat grupo', svg: '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5z"/><path d="M9.5 8.8c.2-.4.5-.4.8-.4h.6c.2 0 .4.1.5.4l.6 1.4c.1.2 0 .5-.1.6l-.5.6c.6 1 1.4 1.8 2.4 2.4l.6-.5c.2-.1.4-.2.6-.1l1.4.6c.3.1.4.3.4.5v.6c0 .3-.2.6-.6.8-.6.3-1.6.4-2.8-.1-1.6-.6-3.3-2.2-4-3.9-.5-1.2-.4-2.2 0-2.9z"/>' },
    { id: 'social_instagram', category: 'social', brandColor: '#E4405F', label: 'Instagram', keywords: 'instagram ig insta reel stories perfil', svg: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1"/>' },
    { id: 'social_tiktok', category: 'social', brandColor: '#00F2EA', label: 'TikTok', keywords: 'tiktok tt video musical perfil', svg: '<path d="M14 4v10.5a3.5 3.5 0 1 1-3-3.46"/><path d="M14 4c.8 2.4 2.5 3.8 5 4.2"/>' },
    { id: 'social_x', category: 'social', brandColor: '#e2e8f0', label: 'X / Twitter', keywords: 'x twitter tweet handle perfil', svg: '<path d="M4 4l16 16"/><path d="M20 4L4 20"/><path d="M4 4h4l12 16h-4z"/>' },
    { id: 'social_facebook', category: 'social', brandColor: '#1877F2', label: 'Facebook', keywords: 'facebook fb meta perfil pagina grupo', svg: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M15 8h-2a2 2 0 0 0-2 2v11"/><path d="M9.5 13.5H15"/>' },
    { id: 'social_youtube', category: 'social', brandColor: '#ef4444', label: 'YouTube', keywords: 'youtube yt canal video stream', svg: '<rect x="2.5" y="5.5" width="19" height="13" rx="3.5"/><polygon points="10 9 16 12 10 15 10 9"/>' },
    { id: 'social_linkedin', category: 'social', brandColor: '#0A66C2', label: 'LinkedIn', keywords: 'linkedin trabajo empresa empleo profesional', svg: '<rect x="3" y="3" width="18" height="18" rx="3"/><line x1="8" y1="10.5" x2="8" y2="17"/><circle cx="8" cy="7.5" r="0.9"/><path d="M12 17v-6.5m0 2c0-1.5 1.2-2.2 2.4-2.2s2.1.8 2.1 2.4V17"/>' },
    { id: 'social_discord', category: 'social', brandColor: '#5865F2', label: 'Discord', keywords: 'discord dc servidor voz chat gamer', svg: '<path d="M7.5 6.5c2.8-.8 6.2-.8 9 0l2.2 9.2c-1.8 1.5-3.8 2.2-6.7 2.2s-4.9-.7-6.7-2.2L7.5 6.5z"/><circle cx="9.5" cy="12" r="1.2"/><circle cx="14.5" cy="12" r="1.2"/>' },
    { id: 'social_reddit', category: 'social', brandColor: '#FF4500', label: 'Reddit', keywords: 'reddit subreddit karma foro u/', svg: '<circle cx="12" cy="13.5" r="6.5"/><circle cx="9.5" cy="13" r="1"/><circle cx="14.5" cy="13" r="1"/><path d="M9.5 16.2c1.4.9 3.6.9 5 0"/><path d="M12 7l1.5-3.5 3.5.8"/><circle cx="18" cy="4.5" r="1.2"/>' },
    { id: 'social_snapchat', category: 'social', brandColor: '#FACC15', label: 'Snapchat', keywords: 'snapchat snap fantasma', svg: '<path d="M12 3.5c3 0 5 2.1 5 5.2v2.3c.7.4 1.5.5 2 .7-.4.8-1.4 1.2-2 1.6.3 1.4 1.4 2.5 2.8 3-.7.7-1.9.9-2.8 1.2-.5.7-1.2 1.5-2.2 1.5-.8 0-1.6-.6-2.8-.6s-2 .6-2.8.6c-1 0-1.7-.8-2.2-1.5-.9-.3-2.1-.5-2.8-1.2 1.4-.5 2.5-1.6 2.8-3-.6-.4-1.6-.8-2-1.6.5-.2 1.3-.3 2-.7V8.7c0-3.1 2-5.2 5-5.2z"/>' },
    { id: 'social_twitch', category: 'social', brandColor: '#9146FF', label: 'Twitch', keywords: 'twitch stream directo gamer', svg: '<path d="M4 4h16v10l-4 4h-4l-3 2.5V18H4V4z"/><line x1="10" y1="8.5" x2="10" y2="12"/><line x1="14.5" y1="8.5" x2="14.5" y2="12"/>' },
    { id: 'social_pinterest', category: 'social', brandColor: '#E60023', label: 'Pinterest', keywords: 'pinterest pin tablero imagen', svg: '<circle cx="12" cy="12" r="9"/><path d="M10 19l1.8-7.5"/><path d="M9.5 14c-.7-.8-1-2-.6-3.2.5-1.7 2.2-2.6 3.9-2.3 1.8.3 2.7 1.8 2.2 3.5-.4 1.5-1.7 2.5-3 2.2-.8-.2-1.2-.8-1-1.6"/>' },
    { id: 'social_threads', category: 'social', brandColor: '#cbd5e1', label: 'Threads', keywords: 'threads meta microblogging', svg: '<path d="M16.5 10.5c-.5-2.5-2.2-4-4.7-4-2.8 0-4.8 2.1-4.8 5.5s2 5.5 5 5.5c2.1 0 3.7-.9 4.5-2.3"/><path d="M15.5 12.2c0 1.8-1.1 2.8-2.6 2.8-1.2 0-2-.7-2-1.8 0-1.2.9-2 2.4-2 1 0 1.8.3 2.2.8v-1.8c0-1.2-.8-2-2.2-2"/>' },
    { id: 'social_github', category: 'social', brandColor: '#a78bfa', label: 'GitHub', keywords: 'github git developer codigo repo commit', svg: '<path d="M9 19c-4 1.2-4-2-5.5-2.5m11 5v-3.5c0-1 .3-1.8-.5-2.2 2.5-.3 5-1.2 5-5.3a4.1 4.1 0 0 0-1.1-2.9 3.8 3.8 0 0 0-.1-2.8s-.9-.3-2.9 1.1a10 10 0 0 0-5.4 0C7.5 3.5 6.6 3.8 6.6 3.8a3.8 3.8 0 0 0-.1 2.8 4.1 4.1 0 0 0-1.1 2.9c0 4.1 2.5 5 5 5.3-.6.5-.7 1.3-.5 2.2V21"/>' },
    { id: 'social_signal', category: 'social', brandColor: '#3A76F0', label: 'Signal', keywords: 'signal chat cifrado seguro telefono', svg: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="3.5 2.5"/><path d="M17.5 16.5L19.5 20l-3.8-1.2"/>' },
    { id: 'social_vk', category: 'social', brandColor: '#0077FF', label: 'VK / VKontakte', keywords: 'vk vkontakte rusia perfil', svg: '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="M7 9.5c.4 3.5 2.3 5.5 5.2 5.5V9.5m0 3c1.6 0 2.7-1.2 3.3-3m-3.3 3c1.5.2 2.8 1.2 3.6 2.8"/>' },
    { id: 'social_bluesky', category: 'social', brandColor: '#0085FF', label: 'Bluesky', keywords: 'bluesky bsky atproto social', svg: '<path d="M12 11c-1.8-3.4-5-6.2-7.2-6.2-1.3 0-1.8 1-1.5 2.7.3 1.8 1.4 4.2 3.2 5.3-1.6.4-2.5 1.4-2 2.8.6 1.7 2.8 3.4 4.7 2.4 1.2-.6 2.1-2.2 2.8-3.5.7 1.3 1.6 2.9 2.8 3.5 1.9 1 4.1-.7 4.7-2.4.5-1.4-.4-2.4-2-2.8 1.8-1.1 2.9-3.5 3.2-5.3.3-1.7-.2-2.7-1.5-2.7-2.2 0-5.4 2.8-7.2 6.2z"/>' },
    { id: 'social_mastodon', category: 'social', brandColor: '#6364FF', label: 'Mastodon', keywords: 'mastodon fediverse instancia', svg: '<path d="M4.5 9.5c0-3.5 2.8-5 7.5-5s7.5 1.5 7.5 5v4.5c0 2.8-2.2 4-5.5 4.2l-3.5.3v1.5c-3.5-.3-6-1.8-6-5.2V9.5z"/><path d="M8.5 14v-3.8c0-1 .8-1.7 1.7-1.7s1.8.7 1.8 1.8v2.2m0-2.2c0-1.1.8-1.8 1.8-1.8s1.7.7 1.7 1.7V14"/>' },
    { id: 'social_kick', category: 'social', brandColor: '#53FC18', label: 'Kick', keywords: 'kick stream directo', svg: '<path d="M6 4h4v6l5-6h4l-5.5 6.8L19.5 20h-4.3l-5.2-6.5V20H6V4z"/>' },
    { id: 'social_profile', category: 'social', brandColor: '#818cf8', label: 'Perfil Social (Otro)', keywords: 'red social perfil cuenta generico', svg: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><circle cx="9.5" cy="10" r="1"/><circle cx="14.5" cy="10" r="1"/>' },

    // Web y Servicios
    { id: 'url', category: 'web', label: 'URL / Enlace', keywords: 'url enlace link http', svg: '<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2"/>' },
    { id: 'website', category: 'web', label: 'Sitio Web', keywords: 'sitio web pagina navegador html', svg: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><circle cx="6.5" cy="6.5" r="0.8"/><circle cx="9.5" cy="6.5" r="0.8"/>' },
    { id: 'email', category: 'web', label: 'Correo Electrónico', keywords: 'email correo mail arroba', svg: '<rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/>' },
    { id: 'repo', category: 'web', label: 'Repositorio / Código', keywords: 'github gitlab codigo git rama', svg: '<circle cx="7" cy="6" r="2.2"/><circle cx="7" cy="18" r="2.2"/><circle cx="17" cy="8" r="2.2"/><line x1="7" y1="8.2" x2="7" y2="15.8"/><path d="M17 10.2c0 3.8-4 4.8-10 4.8"/>' },
    { id: 'api', category: 'web', label: 'API / Endpoint', keywords: 'api json rest graphql endpoint', svg: '<polyline points="8 8 4 12 8 16"/><polyline points="16 8 20 12 16 16"/><line x1="13.5" y1="6" x2="10.5" y2="18"/>' },
    { id: 'forum', category: 'web', label: 'Foro / Darknet', keywords: 'foro darknet onion telegram canal', svg: '<path d="M4 5h16v10H8l-4 4V5z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="12" x2="13" y2="12"/>' },
    { id: 'hashtag', category: 'web', label: 'Hashtag / Tema', keywords: 'hashtag tendencia etiqueta keyword', svg: '<line x1="9" y1="4" x2="7" y2="20"/><line x1="17" y1="4" x2="15" y2="20"/><line x1="4" y1="9" x2="20" y2="9"/><line x1="3" y1="15" x2="19" y2="15"/>' },

    // Dispositivos y Hardware
    { id: 'desktop', category: 'devices', label: 'Ordenador / PC', keywords: 'pc ordenador escritorio monitor', svg: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><line x1="8" y1="20" x2="16" y2="20"/><line x1="12" y1="16" x2="12" y2="20"/>' },
    { id: 'laptop', category: 'devices', label: 'Portátil / Laptop', keywords: 'portatil laptop notebook', svg: '<rect x="4" y="5" width="16" height="10" rx="1.5"/><path d="M2 18h20l-1.5-3h-17L2 18z"/>' },
    { id: 'mobile', category: 'devices', label: 'Teléfono Móvil', keywords: 'movil celular smartphone android iphone', svg: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><line x1="10.5" y1="18.5" x2="13.5" y2="18.5"/>' },
    { id: 'camera', category: 'devices', label: 'Cámara / CCTV', keywords: 'camara cctv vigilancia foto', svg: '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.2"/><path d="M8 7l1.5-2.5h5L16 7"/>' },
    { id: 'usb', category: 'devices', label: 'USB / Disco', keywords: 'usb disco memoria almacenamiento hardware', svg: '<rect x="6" y="8" width="12" height="12" rx="2"/><rect x="8.5" y="3" width="7" height="5"/><line x1="10.5" y1="5.5" x2="10.5" y2="5.6"/><line x1="13.5" y1="5.5" x2="13.5" y2="5.6"/>' },
    { id: 'iot', category: 'devices', label: 'IoT / Sensor', keywords: 'iot chip procesador sensor placa', svg: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/>' },
    { id: 'sim', category: 'devices', label: 'SIM / IMEI', keywords: 'sim imei imsi tarjeta', svg: '<path d="M6 3h9l4 4v14H6V3z"/><rect x="9" y="11" width="6" height="6" rx="1"/>' },
    { id: 'mac', category: 'devices', label: 'Dirección MAC / NIC', keywords: 'mac tarjeta red ethernet', svg: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h2v4H7zM11 10h2v4h-2zM15 10h2v4h-2z"/>' },

    // Comunicaciones y Archivos
    { id: 'phone_num', category: 'comms', label: 'Número de Teléfono', keywords: 'telefono llamada numero whatsapp', svg: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2C9.5 20.5 3.5 14.5 3 6a2 2 0 0 1 2-2z"/>' },
    { id: 'message', category: 'comms', label: 'Mensaje / Chat', keywords: 'chat sms whatsapp telegram mensaje', svg: '<path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 20.5l1.4-5.2A8.5 8.5 0 1 1 21 11.5z"/>' },
    { id: 'document', category: 'comms', label: 'Documento / PDF', keywords: 'documento pdf texto informe', svg: '<path d="M6 3h8l5 5v13H6V3z"/><polyline points="14 3 14 8 19 8"/><line x1="9" y1="12" x2="16" y2="12"/><line x1="9" y1="16" x2="14" y2="16"/>' },
    { id: 'image_file', category: 'comms', label: 'Imagen / Foto', keywords: 'imagen foto exif metadatos', svg: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><polyline points="21 16 15.5 10.5 6 20"/>' },
    { id: 'screenshot', category: 'comms', label: 'Captura de Pantalla', keywords: 'captura screenshot evidencia pantalla', svg: '<rect x="3" y="4" width="18" height="14" rx="2"/><polyline points="7 14 10.5 10.5 13.5 13.5 17 9.5"/><line x1="8" y1="21" x2="16" y2="21"/>' },
    { id: 'database', category: 'comms', label: 'Base de Datos', keywords: 'base de datos sql dump tabla', svg: '<ellipse cx="12" cy="6" rx="7" ry="2.8"/><path d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6"/><path d="M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/>' },
    { id: 'archive', category: 'comms', label: 'Archivo / ZIP', keywords: 'zip rar paquete binario', svg: '<path d="M4 5h16v14H4z"/><line x1="12" y1="5" x2="12" y2="19"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="10" y1="12" x2="14" y2="12"/>' },
    { id: 'credentials', category: 'comms', label: 'Credenciales / Clave', keywords: 'password contraseña clave hash token', svg: '<circle cx="8" cy="14" r="3.5"/><path d="M11 11.5L19 3.5l2 2-2 2 1.5 1.5-2 2L17 9.5"/>' },
    { id: 'pgp_key', category: 'comms', label: 'Clave PGP / Firma', keywords: 'pgp gpg cifrado clave publica', svg: '<path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z"/><circle cx="12" cy="11" r="2"/><line x1="12" y1="13" x2="12" y2="16"/>' },

    // Finanzas y Cripto
    { id: 'bank', category: 'finance', label: 'Cuenta Bancaria', keywords: 'banco iban cuenta transferencia', svg: '<path d="M3 9l9-5 9 5H3z"/><line x1="5" y1="12" x2="5" y2="17"/><line x1="10" y1="12" x2="10" y2="17"/><line x1="14" y1="12" x2="14" y2="17"/><line x1="19" y1="12" x2="19" y2="17"/><line x1="3" y1="19.5" x2="21" y2="19.5"/>' },
    { id: 'credit_card', category: 'finance', label: 'Tarjeta / Pago', keywords: 'tarjeta credito bin visa', svg: '<rect x="3" y="5" width="18" height="14" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="7" y1="15" x2="11" y2="15"/>' },
    { id: 'crypto_wallet', category: 'finance', label: 'Wallet Cripto', keywords: 'bitcoin ethereum usdt wallet billetera blockchain', svg: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M15 11h6v4h-6a2 2 0 0 1 0-4z"/><circle cx="15.5" cy="13" r="0.8"/>' },
    { id: 'transaction', category: 'finance', label: 'Transacción / TX', keywords: 'transaccion dinero tx hash envio', svg: '<path d="M4 9h14l-3-3"/><path d="M20 15H6l3 3"/>' },
    { id: 'money', category: 'finance', label: 'Fondos / Divisa', keywords: 'dinero dolar euro fraude lavado', svg: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9c0-1.1-1.1-2-2.5-2s-2.5.9-2.5 2c0 2.5 5 1.5 5 4 0 1.1-1.1 2-2.5 2s-2.5-.9-2.5-2"/><line x1="12" y1="5.5" x2="12" y2="18.5"/>' },

    // Amenazas y Seguridad
    { id: 'malware', category: 'threats', label: 'Malware / Troyano', keywords: 'malware virus troyano payload bin', svg: '<circle cx="12" cy="13" r="5"/><path d="M9 8.5L7 5M15 8.5L17 5M4 12h3M17 12h3M5 17l2.5-1.5M19 17l-2.5-1.5M12 8v10"/>' },
    { id: 'vulnerability', category: 'threats', label: 'Vulnerabilidad / CVE', keywords: 'cve exploit vulnerabilidad fallo', svg: '<path d="M12 3L2.5 19.5h19L12 3z"/><line x1="12" y1="10" x2="12" y2="14"/><circle cx="12" cy="17" r="0.8"/>' },
    { id: 'phishing', category: 'threats', label: 'Phishing / Engaño', keywords: 'phishing anzuelo estafa spoofing', svg: '<path d="M16 4v10a4 4 0 0 1-8 0v-2l2 2"/><circle cx="16" cy="4" r="1.5"/>' },
    { id: 'apt', category: 'threats', label: 'Actor / APT', keywords: 'apt amenaza atacante hacker', svg: '<path d="M12 3c4.5 0 7 3 7 7 0 2.5-1 4-2 5v4H7v-4c-1-1-2-2.5-2-5 0-4 2.5-7 7-7z"/><circle cx="9.5" cy="11" r="1.2"/><circle cx="14.5" cy="11" r="1.2"/>' },
    { id: 'ioc', category: 'threats', label: 'Indicador (IoC)', keywords: 'ioc indicador artefacto yara', svg: '<polygon points="12 2 22 12 12 22 2 12"/><circle cx="12" cy="12" r="2.5"/>' },
    { id: 'leak', category: 'threats', label: 'Brecha / Leak', keywords: 'brecha filtracion leak dump', svg: '<path d="M12 3c-3 4.5-6 7.5-6 11a6 6 0 0 0 12 0c0-3.5-3-6.5-6-11z"/>' },
    { id: 'ransomware', category: 'threats', label: 'Ransomware / Bloqueo', keywords: 'ransomware extorsion cifrado', svg: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M10 14l4 4m0-4l-4 4"/>' },

    // Vehículos y Transporte
    { id: 'car', category: 'transport', label: 'Vehículo / Auto', keywords: 'coche auto vehiculo matricula', svg: '<path d="M5 16l1.5-5h11L19 16v3H5v-3z"/><circle cx="7.5" cy="16.5" r="1.3"/><circle cx="16.5" cy="16.5" r="1.3"/><line x1="3.5" y1="16" x2="20.5" y2="16"/>' },
    { id: 'plate', category: 'transport', label: 'Matrícula / Placa', keywords: 'matricula placa patente', svg: '<rect x="2.5" y="7" width="19" height="10" rx="2"/><line x1="6" y1="12" x2="18" y2="12"/>' },
    { id: 'plane', category: 'transport', label: 'Avión / Vuelo', keywords: 'avion vuelo aeropuerto tailnumber', svg: '<path d="M12 2l2 7 7 2v2l-7-1.5V17l2.5 2v1.5L12 19.5l-4.5 1V19L10 17v-5.5L3 13v-2l7-2 2-7z"/>' },
    { id: 'ship', category: 'transport', label: 'Buque / Barco', keywords: 'barco buque maritimo ais puerto', svg: '<path d="M4 15l2 4h12l2-4-8-3-8 3z"/><path d="M8 13V7h8v6"/><line x1="12" y1="4" x2="12" y2="7"/>' },
    { id: 'package', category: 'transport', label: 'Envío / Paquete', keywords: 'paquete envio tracking logistica', svg: '<polygon points="12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5"/><line x1="12" y1="12" x2="12" y2="21"/><polyline points="4 7.5 12 12 20 7.5"/>' },

    // Evidencia y Marcadores
    { id: 'evidence', category: 'evidence', label: 'Evidencia / Prueba', keywords: 'evidencia prueba lupa investigacion', svg: '<circle cx="10.5" cy="10.5" r="6.5"/><line x1="15.5" y1="15.5" x2="20.5" y2="20.5"/>' },
    { id: 'flag', category: 'evidence', label: 'Marcador / Hito', keywords: 'bandera marcador hito importante', svg: '<line x1="5" y1="3" x2="5" y2="21"/><path d="M5 4h12l-2.5 4L17 12H5"/>' },
    { id: 'event', category: 'evidence', label: 'Evento / Fecha', keywords: 'evento fecha cronologia timeline reloj', svg: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>' },
    { id: 'tag', category: 'evidence', label: 'Etiqueta / Concepto', keywords: 'etiqueta tag categoria', svg: '<path d="M3 12V4h8l9 9-8 8-9-9z"/><circle cx="7.5" cy="8.5" r="1.2"/>' },
    { id: 'custom_node', category: 'evidence', label: 'Nodo Genérico', keywords: 'generico nodo custom caja', svg: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>' }
  ];

  const TYPE_MAP = {};
  const CAT_MAP = {};
  CATEGORIES.forEach(c => { CAT_MAP[c.id] = c; });
  ENTITY_TYPES.forEach(t => {
    t.color = t.brandColor || (CAT_MAP[t.category] ? CAT_MAP[t.category].color : '#38bdf8');
    TYPE_MAP[t.id] = t;
  });

  function renderHtmlIcon(typeId, size = 16, color = 'currentColor') {
    const t = TYPE_MAP[typeId] || TYPE_MAP.custom_node;
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${t.svg}</svg>`;
  }

  window.Grafos.Icons = {
    CATEGORIES,
    ENTITY_TYPES,
    TYPE_MAP,
    CAT_MAP,
    renderHtmlIcon
  };
})();
