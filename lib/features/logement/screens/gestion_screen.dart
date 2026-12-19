import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/theme/app_theme.dart';
import '../../logement/screens/logement_detail_screen.dart';
import '../../market/screens/article_detail_screen.dart';
import '../../hebergement/screens/hebergement_detail_screen.dart';
import 'edit_logement_screen.dart';
import '../../market/screens/edit_article_screen.dart';
import '../../hebergement/screens/edit_hebergement_screen.dart';
import '../../reservation/screens/mes_reservations_hote_screen.dart';
import '../../../core/mixins/refreshable_state.dart';
import '../../../core/onboarding/tour_step.dart';
import '../../../core/onboarding/tour_texts.dart';
import '../../../core/onboarding/tour_button.dart';

class GestionScreen extends StatefulWidget {
  const GestionScreen({super.key});

  @override
  State<GestionScreen> createState() => _GestionScreenState();
}

class _GestionScreenState extends State<GestionScreen>
    with SingleTickerProviderStateMixin, RefreshableState {
  final _supabase = Supabase.instance.client;
  TabController? _tabController;
  bool _isLoading = true;
  bool _peutLogement = false;
  bool _peutArticle = false;
  bool _peutHebergement = false;
  List<Map<String, dynamic>> _logements = [];
  List<Map<String, dynamic>> _articles = [];
  List<Map<String, dynamic>> _hebergements = [];
  int _nbReservationsEnAttente = 0;

  int get _nbTypesActifs =>
      [_peutLogement, _peutArticle, _peutHebergement].where((v) => v).length;

  final _tourHeroKey = GlobalKey();
  final _tourTabsKey = GlobalKey();
  final _tourAnnonceKey = GlobalKey();
  final _tourActionsKey = GlobalKey();

  List<TourStep> get _tourSteps => buildTourSteps(
        [_tourHeroKey, _tourTabsKey, _tourAnnonceKey, _tourActionsKey],
        tourGestionTexts,
      );

  // Le tour ne met en avant que la première annonce de l'onglet affiché par
  // défaut (Logements si l'utilisateur peut en publier, sinon Articles) —
  // suffisant pour illustrer le pattern, pas besoin de cibler chaque carte.
  GlobalKey? _tourKeyPourItem(bool estLogement, int index) {
    if (index != 0) return null;
    final estListePrincipale = _peutLogement ? estLogement : !estLogement;
    return estListePrincipale ? _tourAnnonceKey : null;
  }

  @override
  void initState() {
    super.initState();
    _charger();
  }

  @override
  void dispose() {
    _tabController?.dispose();
    super.dispose();
  }

  @override
  Future<void> refresh() => _charger();

  Future<void> _charger() async {
    final userId = _supabase.auth.currentUser?.id;
    if (userId == null) {
      setState(() => _isLoading = false);
      return;
    }
    try {
      final profil = await _supabase.from('users').select('sous_roles').eq('id', userId).single();
      final sousRoles = List<String>.from(profil['sous_roles'] ?? []);
      final peutLogement = sousRoles.contains('proprietaire');
      final peutArticle = sousRoles.contains('commercant') || sousRoles.contains('vendeur_independant');
      final peutHebergement = sousRoles.contains('hotelier');

      final resultats = await Future.wait([
        if (peutLogement)
          _supabase.from('logements').select().eq('proprietaire_id', userId).order('date_publication', ascending: false)
        else
          Future.value(<Map<String, dynamic>>[]),
        if (peutArticle)
          _supabase.from('articles').select().eq('vendeur_id', userId).order('date_publication', ascending: false)
        else
          Future.value(<Map<String, dynamic>>[]),
        if (peutHebergement)
          _supabase.from('hebergements').select().eq('proprietaire_id', userId).order('date_publication', ascending: false)
        else
          Future.value(<Map<String, dynamic>>[]),
        if (peutHebergement)
          _supabase.from('reservations').select('id').eq('proprietaire_id', userId).eq('statut', 'en_attente')
        else
          Future.value(<Map<String, dynamic>>[]),
      ]);

      if (mounted) {
        setState(() {
          _peutLogement = peutLogement;
          _peutArticle = peutArticle;
          _peutHebergement = peutHebergement;
          _logements = List<Map<String, dynamic>>.from(resultats[0] as List);
          _articles = List<Map<String, dynamic>>.from(resultats[1] as List);
          _hebergements = List<Map<String, dynamic>>.from(resultats[2] as List);
          _nbReservationsEnAttente = (resultats[3] as List).length;
          if (_nbTypesActifs > 1) {
            _tabController = TabController(length: _nbTypesActifs, vsync: this);
          }
          _isLoading = false;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _toggleStatut(String table, Map<String, dynamic> item) async {
    final nouveauStatut = item['statut'] == 'disponible' ? 'suspendu' : 'disponible';
    try {
      await _supabase.from(table).update({'statut': nouveauStatut}).eq('id', item['id']);
      if (mounted) setState(() => item['statut'] = nouveauStatut);
    } catch (_) {}
  }

  // Réservé aux logements : bascule disponible <-> loué, indépendamment de
  // _toggleStatut (disponible <-> suspendu) qui masque complètement l'annonce.
  // Un logement "loué" reste visible publiquement avec un tampon.
  Future<void> _toggleLoue(Map<String, dynamic> item) async {
    final nouveauStatut = item['statut'] == 'loue' ? 'disponible' : 'loue';
    try {
      await _supabase.from('logements').update({'statut': nouveauStatut}).eq('id', item['id']);
      if (mounted) setState(() => item['statut'] = nouveauStatut);
    } catch (_) {}
  }

  Future<void> _supprimer(String table, String id) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(MboaSizes.radiusXl)),
        title: const Text('Supprimer cette annonce ?', style: TextStyle(fontFamily: 'Poppins', fontWeight: FontWeight.w700)),
        content: const Text('Cette action est définitive.', style: TextStyle(fontFamily: 'Poppins', color: MboaColors.textMuted)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Annuler')),
          ElevatedButton(
            onPressed: () => Navigator.pop(context, true),
            style: ElevatedButton.styleFrom(backgroundColor: MboaColors.danger),
            child: const Text('Supprimer'),
          ),
        ],
      ),
    );
    if (confirm != true) return;
    try {
      await _supabase.from(table).delete().eq('id', id);
      if (mounted) {
        setState(() {
          _logements.removeWhere((l) => l['id'] == id);
          _articles.removeWhere((a) => a['id'] == id);
        });
      }
    } catch (_) {}
  }

  Color _couleurModeration(String statutModeration) {
    switch (statutModeration) {
      case 'a_verifier':
        return MboaColors.boost;
      case 'bloque':
        return MboaColors.danger;
      default:
        return MboaColors.textMuted;
    }
  }

  String _libelleModeration(String statutModeration) {
    switch (statutModeration) {
      case 'en_attente':
        return 'Analyse en cours';
      case 'a_verifier':
        return 'En vérification';
      case 'bloque':
        return 'Bloqué';
      default:
        return '';
    }
  }

  String _formatPrix(dynamic prix) {
    final p = (prix ?? 0) as int;
    return '${p.toString().replaceAllMapped(RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'), (m) => '${m[1]} ')} FCFA';
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const Scaffold(
        backgroundColor: MboaColors.background,
        body: Center(child: CircularProgressIndicator(color: MboaColors.primary)),
      );
    }

    if (_nbTypesActifs == 0) {
      return const Scaffold(
        backgroundColor: MboaColors.background,
        body: Center(child: Text('Aucune annonce à gérer', style: MboaTextStyles.muted)),
      );
    }

    final reservationsAction = _peutHebergement
        ? Padding(
            padding: const EdgeInsets.only(right: 4),
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                IconButton(
                  icon: const Icon(Icons.event_note_rounded, color: MboaColors.text),
                  tooltip: 'Réservations reçues',
                  onPressed: () async {
                    await Navigator.push(context, MaterialPageRoute(builder: (_) => const MesReservationsHoteScreen()));
                    _charger();
                  },
                ),
                if (_nbReservationsEnAttente > 0)
                  Positioned(
                    top: 6,
                    right: 6,
                    child: Container(
                      padding: const EdgeInsets.all(4),
                      decoration: const BoxDecoration(color: MboaColors.danger, shape: BoxShape.circle),
                      child: Text('$_nbReservationsEnAttente',
                          style: const TextStyle(fontFamily: 'Poppins', fontSize: 9, fontWeight: FontWeight.w800, color: Colors.white)),
                    ),
                  ),
              ],
            ),
          )
        : null;

    final sections = <MapEntry<String, Widget>>[
      if (_peutLogement) MapEntry('🏠 Logements (${_logements.length})', _buildListeLogements()),
      if (_peutArticle) MapEntry('🛒 Articles (${_articles.length})', _buildListeArticles()),
      if (_peutHebergement) MapEntry('🏨 Hébergements (${_hebergements.length})', _buildListeHebergements()),
    ];

    if (_nbTypesActifs <= 1) {
      return Scaffold(
        backgroundColor: MboaColors.background,
        appBar: AppBar(
          backgroundColor: Colors.white,
          elevation: 0,
          title: KeyedSubtree(
            key: _tourHeroKey,
            child: const Text('📋 Gestion',
                style: TextStyle(fontFamily: 'Poppins', fontSize: 18, fontWeight: FontWeight.w800, color: MboaColors.text)),
          ),
          actions: [
            if (reservationsAction != null) reservationsAction,
            Padding(
              padding: const EdgeInsets.only(right: 16),
              child: TourButton(steps: _tourSteps),
            ),
          ],
        ),
        body: RefreshIndicator(
          color: MboaColors.primary,
          onRefresh: _charger,
          child: sections.first.value,
        ),
      );
    }

    return Scaffold(
      backgroundColor: MboaColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        title: KeyedSubtree(
          key: _tourHeroKey,
          child: const Text('📋 Gestion',
              style: TextStyle(fontFamily: 'Poppins', fontSize: 18, fontWeight: FontWeight.w800, color: MboaColors.text)),
        ),
        actions: [
          if (reservationsAction != null) reservationsAction,
          Padding(
            padding: const EdgeInsets.only(right: 16),
            child: TourButton(steps: _tourSteps),
          ),
        ],
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(kTextTabBarHeight),
          child: KeyedSubtree(
            key: _tourTabsKey,
            child: TabBar(
              controller: _tabController,
              isScrollable: sections.length > 2,
              labelColor: MboaColors.primary,
              unselectedLabelColor: MboaColors.textMuted,
              indicatorColor: MboaColors.primary,
              labelStyle: const TextStyle(fontFamily: 'Poppins', fontSize: 13, fontWeight: FontWeight.w700),
              tabs: sections.map((s) => Tab(text: s.key)).toList(),
            ),
          ),
        ),
      ),
      body: RefreshIndicator(
        color: MboaColors.primary,
        onRefresh: _charger,
        child: TabBarView(
          controller: _tabController,
          children: sections.map((s) => s.value).toList(),
        ),
      ),
    );
  }

  Widget _buildListeLogements() {
    if (_logements.isEmpty) return _buildVide('🏠', 'Aucun logement publié');
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: _logements.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (context, index) => _buildCard(
        item: _logements[index],
        table: 'logements',
        emoji: '🏠',
        onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => LogementDetailScreen(logement: _logements[index]))),
        onEdit: () async {
          final modifie = await Navigator.push<bool>(
              context, MaterialPageRoute(builder: (_) => EditLogementScreen(logement: _logements[index])));
          if (modifie == true) _charger();
        },
        tourKey: _tourKeyPourItem(true, index),
        actionsTourKey: _tourKeyPourItem(true, index) != null ? _tourActionsKey : null,
      ),
    );
  }

  Widget _buildListeArticles() {
    if (_articles.isEmpty) return _buildVide('🛒', 'Aucun article publié');
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: _articles.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (context, index) => _buildCard(
        item: _articles[index],
        table: 'articles',
        emoji: '📦',
        onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ArticleDetailScreen(article: _articles[index]))),
        onEdit: () async {
          final modifie = await Navigator.push<bool>(
              context, MaterialPageRoute(builder: (_) => EditArticleScreen(article: _articles[index])));
          if (modifie == true) _charger();
        },
        tourKey: _tourKeyPourItem(false, index),
        actionsTourKey: _tourKeyPourItem(false, index) != null ? _tourActionsKey : null,
      ),
    );
  }

  Widget _buildListeHebergements() {
    if (_hebergements.isEmpty) return _buildVide('🏨', 'Aucun hébergement publié');
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: _hebergements.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (context, index) => _buildCard(
        item: _hebergements[index],
        table: 'hebergements',
        emoji: '🏨',
        onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => HebergementDetailScreen(hebergement: _hebergements[index]))),
        onEdit: () async {
          final modifie = await Navigator.push<bool>(
              context, MaterialPageRoute(builder: (_) => EditHebergementScreen(hebergement: _hebergements[index])));
          if (modifie == true) _charger();
        },
      ),
    );
  }

  Widget _buildCard({
    required Map<String, dynamic> item,
    required String table,
    required String emoji,
    required VoidCallback onTap,
    required VoidCallback onEdit,
    GlobalKey? tourKey,
    GlobalKey? actionsTourKey,
  }) {
    final photos = item['photos'] as List? ?? [];
    final statut = item['statut'] as String? ?? 'disponible';
    final estDisponible = statut == 'disponible';
    final estLogement = table == 'logements';
    final estLoue = estLogement && statut == 'loue';
    final statutModeration = item['statut_moderation'] as String? ?? 'publie';
    final Color couleurStatut = estLoue ? MboaColors.accent : (estDisponible ? MboaColors.verified : MboaColors.textMuted);
    final String libelleStatut = estLoue ? 'Déjà loué' : (estDisponible ? 'Disponible' : 'Suspendu');
    return KeyedSubtree(
      key: tourKey,
      child: Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(MboaSizes.radiusLg),
        boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.05), blurRadius: 8)],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GestureDetector(
            onTap: onTap,
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: Container(
                    width: 64,
                    height: 64,
                    decoration: const BoxDecoration(gradient: MboaColors.cardGradient),
                    child: photos.isNotEmpty
                        ? Image.network(photos[0], fit: BoxFit.cover, errorBuilder: (_, __, ___) => Center(child: Text(emoji, style: const TextStyle(fontSize: 26))))
                        : Center(child: Text(emoji, style: const TextStyle(fontSize: 26))),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(item['titre'] ?? '', maxLines: 1, overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontFamily: 'Poppins', fontSize: 13, fontWeight: FontWeight.w700, color: MboaColors.text)),
                      const SizedBox(height: 3),
                      Text(_formatPrix(item['prix']),
                          style: const TextStyle(fontFamily: 'Poppins', fontSize: 13, fontWeight: FontWeight.w800, color: MboaColors.primary)),
                      const SizedBox(height: 4),
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: couleurStatut.withValues(alpha: 0.1),
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: Text(
                              libelleStatut,
                              style: TextStyle(
                                fontFamily: 'Poppins',
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: couleurStatut,
                              ),
                            ),
                          ),
                          if (statutModeration != 'publie')
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: _couleurModeration(statutModeration).withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(20),
                              ),
                              child: Text(
                                _libelleModeration(statutModeration),
                                style: TextStyle(
                                  fontFamily: 'Poppins',
                                  fontSize: 10,
                                  fontWeight: FontWeight.w700,
                                  color: _couleurModeration(statutModeration),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          const Divider(height: 1),
          const SizedBox(height: 8),
          KeyedSubtree(
            key: actionsTourKey,
            child: Row(
            children: [
              Expanded(
                child: TextButton.icon(
                  onPressed: onEdit,
                  icon: const Icon(Icons.edit_outlined, size: 15),
                  label: const Text('Modifier', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5)),
                  style: TextButton.styleFrom(
                    foregroundColor: MboaColors.primary,
                    padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 8),
                    visualDensity: VisualDensity.compact,
                  ),
                ),
              ),
              Expanded(
                child: TextButton.icon(
                  onPressed: () => _toggleStatut(table, item),
                  icon: Icon(estDisponible ? Icons.pause_circle_outline_rounded : Icons.play_circle_outline_rounded, size: 15),
                  label: Text(estDisponible ? 'Suspendre' : 'Réactiver', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5)),
                  style: TextButton.styleFrom(
                    foregroundColor: MboaColors.boost,
                    padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 8),
                    visualDensity: VisualDensity.compact,
                  ),
                ),
              ),
              if (estLogement && statut != 'suspendu')
                Expanded(
                  child: TextButton.icon(
                    onPressed: () => _toggleLoue(item),
                    icon: Icon(estLoue ? Icons.event_available_rounded : Icons.event_busy_rounded, size: 15),
                    label: Text(estLoue ? 'Remettre dispo' : 'Marquer loué', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5)),
                    style: TextButton.styleFrom(
                      foregroundColor: MboaColors.accent,
                      padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 8),
                      visualDensity: VisualDensity.compact,
                    ),
                  ),
                ),
              Expanded(
                child: TextButton.icon(
                  onPressed: () => _supprimer(table, item['id']),
                  icon: const Icon(Icons.delete_outline_rounded, size: 15),
                  label: const Text('Supprimer', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5)),
                  style: TextButton.styleFrom(
                    foregroundColor: MboaColors.danger,
                    padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 8),
                    visualDensity: VisualDensity.compact,
                  ),
                ),
              ),
            ],
            ),
          ),
        ],
      ),
      ),
    );
  }

  Widget _buildVide(String emoji, String message) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(emoji, style: const TextStyle(fontSize: 56)),
            const SizedBox(height: 16),
            Text(message, style: MboaTextStyles.muted),
          ],
        ),
      ),
    );
  }
}
