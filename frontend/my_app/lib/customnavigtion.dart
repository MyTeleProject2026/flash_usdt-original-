import 'package:flutter/foundation.dart' show kIsWeb, defaultTargetPlatform;
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';

class CustomNavBar extends StatelessWidget implements PreferredSizeWidget {
  final String title;
  final List<Widget>? actions;
  final Widget? leading;

  const CustomNavBar({
    super.key,
    required this.title,
    this.actions,
    this.leading,
  });

  bool get _isIOS => !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

  @override
  Widget build(BuildContext context) {
    return _isIOS ? _buildCupertinoNavigationBar() : _buildMaterialAppBar();
  }

  // CupertinoNavigationBar for iOS
  Widget _buildCupertinoNavigationBar() {
    return CupertinoNavigationBar(
      middle: Text(title),
      leading: leading,
      trailing: actions != null && actions!.isNotEmpty
          ? Row(
              mainAxisSize: MainAxisSize.min,
              children: actions!,
            )
          : null,
    );
  }

  // AppBar for Android
  Widget _buildMaterialAppBar() {
    return AppBar(
      title: Text(title),
      leading: leading,
      actions: actions,
    );
  }

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight);
}

class CustomNavScreen extends StatelessWidget {
  final String title;
  final Widget body;
  final List<Widget>? actions;
  final Widget? leading;

  const CustomNavScreen({
    super.key,
    this.title = 'Flash USDT',
    this.body = const SizedBox.shrink(),
    this.actions,
    this.leading,
  });

  bool get _isIOS => !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

  @override
  Widget build(BuildContext context) {
    final navBar = CustomNavBar(
      title: title,
      actions: actions,
      leading: leading,
    );

    if (_isIOS) {
      return CupertinoPageScaffold(
        navigationBar: navBar as ObstructingPreferredSizeWidget,
        child: SafeArea(child: body),
      );
    }

    return Scaffold(
      appBar: navBar,
      body: body,
    );
  }
}
