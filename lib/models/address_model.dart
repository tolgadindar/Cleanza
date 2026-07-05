import 'package:cloud_firestore/cloud_firestore.dart';

class AddressModel {
  final String id;
  final String title; // Ev, İş vb.
  final String fullAddress;
  final String city;
  final String district;
  final String? neighborhood;
  final Map<String, double>? location; // {lat: ..., lng: ...}
  final bool isDefault; // Varsayılan adres mi?

  AddressModel({
    required this.id,
    required this.title,
    required this.fullAddress,
    required this.city,
    required this.district,
    this.neighborhood,
    this.location,
    this.isDefault = false,
  });

  factory AddressModel.fromMap(Map<String, dynamic> map) {
    return AddressModel(
      id: map['id'] ?? '',
      title: map['title'] ?? 'Adres',
      fullAddress: map['fullAddress'] ?? '',
      city: map['city'] ?? '',
      district: map['district'] ?? '',
      neighborhood: map['neighborhood'] as String?,
      location: map['location'] != null
          ? {
              'lat': (map['location'] as Map)['lat']?.toDouble(),
              'lng': (map['location'] as Map)['lng']?.toDouble(),
            }
          : null,
      isDefault: map['isDefault'] ?? false,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'title': title,
      'fullAddress': fullAddress,
      'city': city,
      'district': district,
      if (neighborhood != null) 'neighborhood': neighborhood,
      'location': location,
      'isDefault': isDefault,
    };
  }

  AddressModel copyWith({
    String? id,
    String? title,
    String? fullAddress,
    String? city,
    String? district,
    String? neighborhood,
    Map<String, double>? location,
    bool? isDefault,
  }) {
    return AddressModel(
      id: id ?? this.id,
      title: title ?? this.title,
      fullAddress: fullAddress ?? this.fullAddress,
      city: city ?? this.city,
      district: district ?? this.district,
      neighborhood: neighborhood ?? this.neighborhood,
      location: location ?? this.location,
      isDefault: isDefault ?? this.isDefault,
    );
  }
}
