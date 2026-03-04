import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import '../core/theme/app_theme.dart';
import '../config/payment_config.dart';

class PaymentWebviewScreen extends StatefulWidget {
  final String? token; // PayTR Token
  final String? htmlContent; // HTML Content (Fallback or other providers)

  const PaymentWebviewScreen({
    super.key,
    this.token,
    this.htmlContent,
  });

  @override
  State<PaymentWebviewScreen> createState() => _PaymentWebviewScreenState();
}

class _PaymentWebviewScreenState extends State<PaymentWebviewScreen> {
  late final WebViewController _controller;
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.white)
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageStarted: (String url) {
            debugPrint('Page started: $url');
          },
          onPageFinished: (String url) {
            setState(() => _isLoading = false);
          },
          onWebResourceError: (WebResourceError error) {
             debugPrint('Web resource error: ${error.description}');
          },
          onNavigationRequest: (NavigationRequest request) {
            // PayTR Konfigürasyonundaki URL'leri kontrol et
            if (request.url.contains(PaymentConfig.successUrl)) {
              // Başarılı ödeme
              Navigator.pop(context, true);
              return NavigationDecision.prevent;
            } else if (request.url.contains(PaymentConfig.failUrl)) {
              // Başarısız ödeme
              Navigator.pop(context, false);
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          },
        ),
      );

      if (widget.token != null) {
        // PayTR Iframe URL'ini yükle
        final paytrUrl = 'https://www.paytr.com/odeme/guvenli/${widget.token}';
        _controller.loadRequest(Uri.parse(paytrUrl));
      } else if (widget.htmlContent != null) {
        _controller.loadHtmlString(widget.htmlContent!);
      }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
         title: const Text('Güvenli Ödeme', style: TextStyle(color: Colors.black)),
         backgroundColor: Colors.white,
         elevation: 0,
         iconTheme: const IconThemeData(color: Colors.black),
      ),
      body: Stack(
        children: [
          WebViewWidget(controller: _controller),
          if (_isLoading)
            Center(child: CircularProgressIndicator(color: AppTheme.primaryOlive)),
        ],
      ),
    );
  }
}
