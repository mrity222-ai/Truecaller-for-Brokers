import 'package:flutter_test/flutter_test.dart';
import 'package:realestate_mobile_app/core/services/settings_service.dart';
import 'package:realestate_mobile_app/features/on_device_ai/nlp/entity_extractor.dart';

void main() {
  group('EntityExtractor Hindi/Hinglish NLP Tests', () {
    test('Extracts 3BHK, Lakh budget, and Facing from Hinglish transcript', () {
      const transcript =
          'Mujhe Noida Sector 137 me 3BHK flat dekhna hai. Budget 85 lakh hai, park facing chahiye.';
      final result = EntityExtractor.extract(transcript);

      expect(result.unitType, equals('3BHK'));
      expect(result.budgetInr, equals(8500000));
      expect(result.extractedCustomFields['Facing'], equals('Park Facing'));
    });

    test('Extracts Crore budget and infers token stage from token/biana keywords', () {
      const transcript =
          'ATS Pristine 4BHK ke liye 2.10 Cr final hai, 5 lakh token biana kal dunga.';
      final result = EntityExtractor.extract(transcript);

      expect(result.unitType, equals('4BHK'));
      expect(result.budgetInr, closeTo(21000000, 1000));
      expect(result.inferredStageId, equals('token_biana_pending'));
    });
  });

  group('AppSettingsModel Serialization Tests', () {
    test('Serializes and deserializes broker profile & sync settings cleanly', () {
      final model = AppSettingsModel(
        brokerName: 'Vikram Singh',
        agencyName: 'NCR Realty',
        reraNumber: 'UPRERA999',
        brokerPhone: '+919800000001',
        isLocalOnlyMode: false,
        serverUrl: 'https://api.ncrrealty.in',
        coldWarningDays: 7,
      );

      final restored = AppSettingsModel.fromJson(model.toJson());
      expect(restored.brokerName, equals('Vikram Singh'));
      expect(restored.agencyName, equals('NCR Realty'));
      expect(restored.reraNumber, equals('UPRERA999'));
      expect(restored.isLocalOnlyMode, isFalse);
      expect(restored.serverUrl, equals('https://api.ncrrealty.in'));
      expect(restored.coldWarningDays, equals(7));
    });
  });
}
