import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';
import '../../../core/database/app_database.dart';
import '../../../core/database/models/inventory_entity.dart';
import '../../../core/theme/app_theme.dart';
import '../../leads_crm/dynamic_schema/field_definition.dart';
import '../../leads_crm/dynamic_schema/dynamic_form_widget.dart';

class AddEditInventoryDialog extends StatefulWidget {
  final InventoryEntity? item;
  final VoidCallback? onSaved;

  const AddEditInventoryDialog({super.key, this.item, this.onSaved});

  static Future<void> show(BuildContext context, {InventoryEntity? item, VoidCallback? onSaved}) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => AddEditInventoryDialog(item: item, onSaved: onSaved),
    );
  }

  @override
  State<AddEditInventoryDialog> createState() => _AddEditInventoryDialogState();
}

class _AddEditInventoryDialogState extends State<AddEditInventoryDialog> {
  final _formKey = GlobalKey<FormState>();
  late TextEditingController _projectController;
  late TextEditingController _unitNumberController;
  late TextEditingController _priceController;
  late TextEditingController _areaController;
  late TextEditingController _locationController;

  String _selectedUnitType = '3BHK';
  String _selectedStatus = 'AVAILABLE';
  Map<String, dynamic> _customSpecs = {};
  List<FieldDefinition> _dynamicFields = [];

  @override
  void initState() {
    super.initState();
    _projectController = TextEditingController(text: widget.item?.projectName ?? '');
    _unitNumberController = TextEditingController(text: widget.item?.unitNumber ?? '');
    _priceController = TextEditingController(
      text: widget.item != null ? (widget.item!.askingPriceInr / 100000).toStringAsFixed(0) : '',
    );
    _areaController = TextEditingController(
      text: widget.item != null ? widget.item!.superAreaSqft.toStringAsFixed(0) : '',
    );
    _locationController = TextEditingController(text: widget.item?.location ?? '');
    _selectedUnitType = widget.item?.unitType ?? '3BHK';
    _selectedStatus = widget.item?.status ?? 'AVAILABLE';
    _customSpecs = Map<String, dynamic>.from(widget.item?.customSpecs ?? {});

    _dynamicFields = [
      const FieldDefinition(
        key: 'facing',
        label: 'Facing',
        type: FieldType.text,
      ),
      const FieldDefinition(
        key: 'furnishing',
        label: 'Furnishing',
        type: FieldType.text,
      ),
      const FieldDefinition(
        key: 'key_location',
        label: 'Key location',
        type: FieldType.text,
      ),
      const FieldDefinition(
        key: 'owner_token_demand',
        label: 'Minimum token',
        type: FieldType.text,
      ),
    ];

    _customSpecs.forEach((k, v) {
      if (!_dynamicFields.any((f) => f.key == k)) {
        _dynamicFields.add(FieldDefinition(
          key: k,
          label: k[0].toUpperCase() + k.substring(1),
          type: FieldType.text,
        ));
      }
    });
  }

  @override
  void dispose() {
    _projectController.dispose();
    _unitNumberController.dispose();
    _priceController.dispose();
    _areaController.dispose();
    _locationController.dispose();
    super.dispose();
  }

  Future<void> _handleSave() async {
    if (!_formKey.currentState!.validate()) return;

    final priceLakhs = double.tryParse(_priceController.text.trim()) ?? 0.0;
    final area = double.tryParse(_areaController.text.trim()) ?? 0.0;

    final item = InventoryEntity(
      id: widget.item?.id ?? const Uuid().v4(),
      projectName: _projectController.text.trim(),
      unitNumber: _unitNumberController.text.trim(),
      unitType: _selectedUnitType,
      superAreaSqft: area,
      askingPriceInr: priceLakhs * 100000,
      status: _selectedStatus,
      location: _locationController.text.trim(),
      customSpecs: _customSpecs,
      createdAt: widget.item?.createdAt ?? DateTime.now(),
    );

    await AppDatabase.instance.saveInventory(item);

    if (mounted) {
      Navigator.pop(context);
      widget.onSaved?.call();
    }
  }

  Widget _fieldLabel(String label) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(
        label,
        style: const TextStyle(
          fontSize: 12.5,
          fontWeight: FontWeight.w600,
          color: AppTheme.textSecondary,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(context).size.height * 0.9,
      ),
      padding: EdgeInsets.only(
        top: 22,
        left: 20,
        right: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      decoration: const BoxDecoration(
        color: AppTheme.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    widget.item == null ? 'Add property' : 'Edit property',
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                      color: AppTheme.textPrimary,
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close, color: AppTheme.textSecondary),
                    visualDensity: VisualDensity.compact,
                  ),
                ],
              ),
              const SizedBox(height: 14),

              _fieldLabel('Project or society'),
              TextFormField(
                controller: _projectController,
                decoration: AppTheme.inputDecoration(),
                validator: (v) => v == null || v.trim().isEmpty ? 'Project is required' : null,
              ),
              const SizedBox(height: 12),

              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _fieldLabel('Unit no.'),
                        TextFormField(
                          controller: _unitNumberController,
                          decoration: AppTheme.inputDecoration(),
                          validator: (v) => v == null || v.trim().isEmpty ? 'Required' : null,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _fieldLabel('Type'),
                        Builder(
                          builder: (context) {
                            final propertyTypes = AppDatabase.instance.getPropertyTypes();
                            if (!propertyTypes.contains(_selectedUnitType) &&
                                _selectedUnitType.trim().isNotEmpty) {
                              propertyTypes.add(_selectedUnitType);
                            }
                            final safeVal = propertyTypes.contains(_selectedUnitType)
                                ? _selectedUnitType
                                : (propertyTypes.isNotEmpty ? propertyTypes.first : '3BHK');
                            return DropdownButtonFormField<String>(
                              value: safeVal,
                              decoration: AppTheme.inputDecoration(),
                              items: propertyTypes
                                  .map((t) => DropdownMenuItem(value: t, child: Text(t, overflow: TextOverflow.ellipsis)))
                                  .toList(),
                              onChanged: (val) {
                                if (val != null) setState(() => _selectedUnitType = val);
                              },
                            );
                          },
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),

              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _fieldLabel('Price (₹ lakh)'),
                        TextFormField(
                          controller: _priceController,
                          keyboardType: TextInputType.number,
                          decoration: AppTheme.inputDecoration(),
                          validator: (v) => v == null || v.trim().isEmpty ? 'Required' : null,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _fieldLabel('Area (sq ft)'),
                        TextFormField(
                          controller: _areaController,
                          keyboardType: TextInputType.number,
                          decoration: AppTheme.inputDecoration(),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),

              _fieldLabel('Status'),
              DropdownButtonFormField<String>(
                value: _selectedStatus,
                decoration: AppTheme.inputDecoration(),
                items: const [
                  DropdownMenuItem(value: 'AVAILABLE', child: Text('Available')),
                  DropdownMenuItem(value: 'BLOCKED', child: Text('Blocked')),
                  DropdownMenuItem(value: 'SOLD', child: Text('Sold')),
                ],
                onChanged: (val) {
                  if (val != null) setState(() => _selectedStatus = val);
                },
              ),
              const SizedBox(height: 12),

              _fieldLabel('Location'),
              TextFormField(
                controller: _locationController,
                decoration: AppTheme.inputDecoration(),
              ),
              const SizedBox(height: 14),

              DynamicFormWidget(
                fields: _dynamicFields,
                initialValues: _customSpecs,
                onValuesChanged: (vals) {
                  _customSpecs = vals;
                },
                onFieldAdded: (newField) {
                  setState(() {
                    _dynamicFields.add(newField);
                  });
                },
              ),
              const SizedBox(height: 18),

              AppTheme.primaryButton(
                label: 'Save property',
                onPressed: _handleSave,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
