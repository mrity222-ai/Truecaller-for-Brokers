import 'keyword_spotter_service.dart';

class ExtractedLeadPayload {
  final double budgetInr;
  final String unitType;
  final String inferredStageId;
  final String preferredLocation;
  final String summary;
  final String actionable;
  final DateTime? suggestedFollowUpDate;
  final List<String> spottedKeywords;
  final Map<String, dynamic> extractedCustomFields;

  ExtractedLeadPayload({
    required this.budgetInr,
    required this.unitType,
    required this.inferredStageId,
    required this.preferredLocation,
    required this.summary,
    required this.actionable,
    this.suggestedFollowUpDate,
    required this.spottedKeywords,
    this.extractedCustomFields = const {},
  });
}

class EntityExtractor {
  static const List<({String canonical, List<String> patterns})> _defaultLocalities = [
    // Uttar Pradesh (major cities & localities first)
    (canonical: 'Sushant Golf City, Lucknow', patterns: ['sushant golf city', 'सुशांत गोल्फ सिटी']),
    (canonical: 'Gomti Nagar Extension, Lucknow', patterns: ['gomti nagar extension', 'gomti nagar ext', 'गोमती नगर एक्सटेंशन']),
    (canonical: 'Gomti Nagar, Lucknow', patterns: ['gomti nagar', 'गोमती नगर']),
    (canonical: 'Hazratganj, Lucknow', patterns: ['hazratganj', 'हजरतगंज']),
    (canonical: 'Indira Nagar, Lucknow', patterns: ['indira nagar lucknow', 'indiranagar lucknow', 'इंदिरा नगर']),
    (canonical: 'Aliganj, Lucknow', patterns: ['aliganj', 'अलीगंज']),
    (canonical: 'Lucknow', patterns: ['lucknow', 'लखनऊ']),
    (canonical: 'Kanpur', patterns: ['kanpur', 'कानपुर']),
    (canonical: 'Varanasi', patterns: ['varanasi', 'banaras', 'benaras', 'वाराणसी', 'बनारस']),
    (canonical: 'Prayagraj', patterns: ['prayagraj', 'allahabad', 'प्रयागराज', 'इलाहाबाद']),
    (canonical: 'Agra', patterns: ['agra', 'आगरा']),
    (canonical: 'Gorakhpur', patterns: ['gorakhpur', 'गोरखपुर']),
    (canonical: 'Meerut', patterns: ['meerut', 'मेरठ']),
    (canonical: 'Bareilly', patterns: ['bareilly', 'बरेली']),
    (canonical: 'Jhansi', patterns: ['jhansi', 'झांसी']),
    (canonical: 'Ayodhya', patterns: ['ayodhya', 'faizabad', 'अयोध्या', 'फैजाबाद']),
    (canonical: 'Aligarh', patterns: ['aligarh', 'अलीगढ़']),
    (canonical: 'Moradabad', patterns: ['moradabad', 'मुरादाबाद']),
    (canonical: 'Mathura', patterns: ['mathura', 'मथुरा']),
    (canonical: 'Ghaziabad', patterns: ['ghaziabad', 'गाजियाबाद']),
    (canonical: 'Greater Noida West', patterns: ['greater noida west', 'noida extension', 'ग्रेटर नोएडा वेस्ट', 'नोएडा एक्सटेंशन']),
    (canonical: 'Greater Noida', patterns: ['greater noida', 'ग्रेटर नोएडा']),
    (canonical: 'Noida Sector 150', patterns: ['sector 150', 'सेक्टर 150']),
    (canonical: 'Noida Sector 137', patterns: ['sector 137', 'सेक्टर 137']),
    (canonical: 'Noida Sector 62', patterns: ['sector 62', 'सेक्टर 62']),
    (canonical: 'Yamuna Expressway', patterns: ['yamuna expressway', 'यमुना एक्सप्रेसवे']),
    (canonical: 'Noida Expressway', patterns: ['noida expressway', 'नोएडा एक्सप्रेसवे']),
    (canonical: 'Noida', patterns: ['noida', 'नोएडा']),
    // Madhya Pradesh (major cities & localities)
    (canonical: 'Arera Colony, Bhopal', patterns: ['arera colony', 'अरेरा कॉलोनी']),
    (canonical: 'Kolar Road, Bhopal', patterns: ['kolar road', 'कोलार रोड']),
    (canonical: 'Hoshangabad Road, Bhopal', patterns: ['hoshangabad road', 'narmadapuram road', 'होशंगाबाद रोड']),
    (canonical: 'Bhopal', patterns: ['bhopal', 'भोपाल']),
    (canonical: 'Vijay Nagar, Indore', patterns: ['vijay nagar indore', 'vijay nagar', 'विजय नगर']),
    (canonical: 'Super Corridor, Indore', patterns: ['super corridor', 'सुपर कॉरिडोर']),
    (canonical: 'Palasia, Indore', patterns: ['palasia', 'पलासिया']),
    (canonical: 'Rau, Indore', patterns: ['rau indore', 'राऊ']),
    (canonical: 'Indore', patterns: ['indore', 'इंदौर']),
    (canonical: 'Jabalpur', patterns: ['jabalpur', 'जबलपुर']),
    (canonical: 'Gwalior', patterns: ['gwalior', 'ग्वालियर']),
    (canonical: 'Ujjain', patterns: ['ujjain', 'उज्जैन']),
    (canonical: 'Sagar', patterns: ['sagar', 'सागर']),
    (canonical: 'Satna', patterns: ['satna', 'सतना']),
    (canonical: 'Rewa', patterns: ['rewa', 'रीवा']),
    (canonical: 'Ratlam', patterns: ['ratlam', 'रतलाम']),
    (canonical: 'Dewas', patterns: ['dewas', 'देवास']),
    // Other NCR
    (canonical: 'Gurugram', patterns: ['gurugram', 'gurgaon', 'गुड़गांव', 'गुरुग्राम']),
    (canonical: 'Faridabad', patterns: ['faridabad', 'फरीदाबाद']),
    (canonical: 'Delhi', patterns: ['new delhi', 'delhi', 'दिल्ली']),
  ];

  static ExtractedLeadPayload extract(
    String transcript, {
    List<String> customLocalities = const [],
  }) {
    final spotResult = KeywordSpotterService.instance.spotKeywords(transcript);
    final textLower = transcript.toLowerCase();

    // 1. Extract Budget
    final budgetInr = _extractBudget(transcript);

    // 2. Extract Unit Type
    final unitType = _extractUnitType(textLower);

    // 3. Infer Sales Stage
    final stageId = _inferStage(textLower, spotResult);

    // 4. Extract Location (custom company localities first, then MP/UP & known cities, empty if none)
    final location = _extractLocation(transcript, customLocalities: customLocalities);

    // 5. Extract Actionable & Follow-up date
    final followUp = _extractFollowUp(transcript);

    // 6. Generate Clean 2-Line Hindi Summary
    final summary = _generateSummary(transcript, unitType, budgetInr, location);

    // 7. Custom Fields mapping
    final customFields = <String, dynamic>{};
    if (textLower.contains('ईस्ट फेसिंग') || textLower.contains('east facing')) {
      customFields['Facing'] = 'East Facing';
    } else if (textLower.contains('पार्क फेसिंग') || textLower.contains('park facing')) {
      customFields['Facing'] = 'Park Facing';
    } else if (textLower.contains('कॉर्नर') || textLower.contains('corner')) {
      customFields['Facing'] = 'Corner Plot';
    }

    if (textLower.contains('लोन') || textLower.contains('loan')) {
      customFields['Loan Status'] = 'Home Loan Needed';
    }

    return ExtractedLeadPayload(
      budgetInr: budgetInr,
      unitType: unitType,
      inferredStageId: stageId,
      preferredLocation: location,
      summary: summary,
      actionable: followUp.actionable,
      suggestedFollowUpDate: followUp.date,
      spottedKeywords: spotResult.matchedKeywords,
      extractedCustomFields: customFields,
    );
  }

  static double _extractBudget(String text) {
    // Check for Crore (करोड़ / cr / crore)
    final crRegex = RegExp(r'(\d+(?:\.\d+)?)\s*(?:करोड़|cr|crore|crores)', caseSensitive: false);
    final crMatch = crRegex.firstMatch(text);
    if (crMatch != null) {
      final val = double.tryParse(crMatch.group(1) ?? '');
      if (val != null) return val * 10000000;
    }

    // Check for Lakh (लाख / lakh / lac / lacs)
    final lakhRegex = RegExp(r'(\d+(?:\.\d+)?)\s*(?:लाख|lakh|lac|lacs)', caseSensitive: false);
    final lakhMatch = lakhRegex.firstMatch(text);
    if (lakhMatch != null) {
      final val = double.tryParse(lakhMatch.group(1) ?? '');
      if (val != null) return val * 100000;
    }

    // Fallback if plain number like 85 or 90 with budget
    final numRegex = RegExp(r'(?:बजट|budget)\s*(?:है|is)?\s*(\d{2,3})', caseSensitive: false);
    final numMatch = numRegex.firstMatch(text);
    if (numMatch != null) {
      final val = double.tryParse(numMatch.group(1) ?? '');
      if (val != null && val >= 20 && val <= 500) {
        return val * 100000; // Assume lakhs
      }
    }

    return 0; // No budget mentioned
  }

  static String _extractUnitType(String textLower) {
    final bhkMatch = RegExp(r'(\d+)\s*(?:bhk|बीएचके)', caseSensitive: false).firstMatch(textLower);
    if (bhkMatch != null) {
      return '${bhkMatch.group(1)}BHK';
    }
    if (textLower.contains('फोर बीएचके')) return '4BHK';
    if (textLower.contains('थ्री बीएचके')) return '3BHK';
    if (textLower.contains('टू बीएचके')) return '2BHK';
    if (textLower.contains('वन बीएचके')) return '1BHK';
    if (textLower.contains('पेंटहाउस') || textLower.contains('penthouse') || textLower.contains('pent house')) {
      return 'Penthouse';
    }
    if (textLower.contains('डुप्लेक्स') || textLower.contains('duplex')) return 'Duplex';
    if (textLower.contains('फार्महाउस') || textLower.contains('farmhouse') || textLower.contains('farm house')) {
      return 'Farmhouse';
    }
    if (textLower.contains('स्टूडियो') || textLower.contains('studio')) return 'Studio';
    if (textLower.contains('बिल्डर फ्लोर') || textLower.contains('builder floor')) return 'Builder Floor';
    if (textLower.contains('शोरूम') || textLower.contains('showroom')) return 'Showroom';
    if (textLower.contains('गोदाम') || textLower.contains('warehouse') || textLower.contains('godown')) {
      return 'Warehouse';
    }
    if (textLower.contains('ऑफिस') || textLower.contains('office')) return 'Office';
    if (textLower.contains('कोठी') || textLower.contains('kothi')) return 'Kothi';
    if (textLower.contains('विला') || textLower.contains('villa')) return 'Villa';
    if (textLower.contains('प्लॉट') || textLower.contains('plot') || textLower.contains('गज')) return 'Plot';
    if (textLower.contains('दुकान') || textLower.contains('shop')) return 'Shop';
    if (textLower.contains('कमर्शियल') || textLower.contains('commercial')) return 'Commercial';
    return '2BHK';
  }

  static String _inferStage(String textLower, SpotResult spotResult) {
    if (textLower.contains('रजिस्ट्री') || textLower.contains('registry') || textLower.contains('डील फाइनल')) {
      return 'deal_closed';
    }
    if (textLower.contains('बयाना') || textLower.contains('टोकन') || textLower.contains('token') || textLower.contains('biana')) {
      return 'token_biana_pending';
    }
    if (textLower.contains('विजिट') || textLower.contains('visit') || textLower.contains('देखने') || textLower.contains('शनिवार') || textLower.contains('कल')) {
      return 'site_visit_scheduled';
    }
    return 'new_lead';
  }

  static String _extractLocation(
    String text, {
    List<String> customLocalities = const [],
  }) {
    final lower = text.toLowerCase();

    // 1. Check company-configured custom localities first (longest match wins)
    final sortedCustom = customLocalities
        .map((s) => s.trim())
        .where((s) => s.isNotEmpty)
        .toList()
      ..sort((a, b) => b.length.compareTo(a.length));
    for (final loc in sortedCustom) {
      if (lower.contains(loc.toLowerCase())) {
        return loc;
      }
    }

    // 2. Check built-in MP, UP & other known cities/localities
    for (final entry in _defaultLocalities) {
      for (final pattern in entry.patterns) {
        if (lower.contains(pattern)) {
          return entry.canonical;
        }
      }
    }

    // No default city: avoid mislabeling unknown localities
    return '';
  }

  static ({String actionable, DateTime date}) _extractFollowUp(String text) {
    final lower = text.toLowerCase();
    final now = DateTime.now();

    if (lower.contains('शनिवार') || lower.contains('saturday')) {
      return (
        actionable: 'शनिवार को साइट विजिट अरेंज करना है।',
        date: now.add(Duration(days: (6 - now.weekday + 7) % 7 == 0 ? 7 : (6 - now.weekday + 7) % 7)),
      );
    }
    if (lower.contains('रविवार') || lower.contains('sunday')) {
      return (
        actionable: 'रविवार को क्लाइंट को फ्लैट दिखाना है।',
        date: now.add(Duration(days: (7 - now.weekday + 7) % 7 == 0 ? 7 : (7 - now.weekday + 7) % 7)),
      );
    }
    if (lower.contains('कल') || lower.contains('tomorrow')) {
      return (
        actionable: 'कल सुबह क्लाइंट को प्रोजेक्ट ब्रोशर और प्राइस लिस्ट भेजना है।',
        date: now.add(const Duration(days: 1)),
      );
    }
    if (lower.contains('टोकन') || lower.contains('बयाना')) {
      return (
        actionable: 'टोकन अमाउंट और बैंक लोन सैंक्शन डिटेल्स कलेक्ट करना है।',
        date: now.add(const Duration(days: 2)),
      );
    }

    return (
      actionable: 'क्लाइंट को रिक्वायरमेंट्स के अनुसार 2-3 ऑप्शन शेयर करना है।',
      date: now.add(const Duration(days: 2)),
    );
  }

  static String _generateSummary(String raw, String unit, double budget, String location) {
    final parts = <String>[];
    if (budget > 0) {
      final budgetStr = budget >= 10000000
          ? '${(budget / 10000000).toStringAsFixed(2)} करोड़'
          : '${(budget / 100000).toStringAsFixed(0)} लाख';
      parts.add('$budgetStr तक में');
    }
    if (location.trim().isNotEmpty) {
      parts.add('${location.trim()} में');
    }
    final prefix = parts.isEmpty ? 'क्लाइंट को' : 'क्लाइंट को ${parts.join(' ')}';
    return '$prefix $unit चाहिए। बातचीत के अनुसार फॉलो-अप और विजिट शेड्यूल की गई है।';
  }
}
